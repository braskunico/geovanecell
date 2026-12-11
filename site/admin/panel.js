'use strict';

const store = window.GeovaneStore;
const db = store.client;
const byId = (id) => document.getElementById(id);
const login = byId('login-form');
const settings = byId('store-form');
const editor = byId('product-form');
let inventory = [];
let editId = null;
let newId = null;
let pendingPhoto = null;
let currentPhoto = '';
let previewUrl = '';
const photoInput = editor.elements.namedItem('photo');
const removePhoto = editor.elements.namedItem('remove_photo');
const photoExtensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
let busy = false;

function notice(message, isError = false) {
  byId('notice').textContent = message;
  byId('notice').classList.toggle('error', isError);
}

function result(response) {
  if (response.error) throw response.error;
  return response.data;
}

async function run(task, fallbackMessage) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll('button:not(:disabled)')];
  for (const button of buttons) button.disabled = true;
  notice('');
  try {
    await task();
  } catch (error) {
    notice(error instanceof Error ? error.message : fallbackMessage, true);
  } finally {
    busy = false;
    for (const button of buttons) button.disabled = false;
  }
}

function showLogin() {
  inventory = [];
  login.reset();
  settings.reset();
  closeEditor();
  renderInventory();
  byId('workspace').hidden = true;
  byId('logout').hidden = true;
  byId('signin').hidden = false;
}

async function openWorkspace(user) {
  const membership = result(await db.from('gc_admins').select('user_id').eq('user_id', user.id).maybeSingle());
  if (!membership) {
    await db.auth.signOut({ scope: 'local' });
    showLogin();
    notice('Esta conta ainda não tem permissão para administrar a loja.', true);
    return;
  }
  const [record, products] = await Promise.all([
    db.from('gc_store').select('*').eq('id', 1).single().then(result),
    store.products(false),
  ]);
  inventory = products;
  for (const [key, value] of Object.entries(record)) {
    const field = settings.elements.namedItem(key);
    if (field) field.value = value ?? '';
  }
  byId('shop-name').textContent = record.name;
  renderInventory();
  byId('signin').hidden = true;
  byId('workspace').hidden = false;
  byId('logout').hidden = false;
}

function renderInventory() {
  byId('empty-products').hidden = inventory.length > 0;
  const entries = inventory.map((product) => {
    const item = document.createElement('li');
    const url = store.photo(product.image_path);
    if (url) {
      const image = document.createElement('img');
      image.src = url;
      image.alt = '';
      image.loading = 'lazy';
      item.append(image);
    }
    const copy = document.createElement('div');
    copy.className = 'item-copy';
    const name = document.createElement('strong');
    name.textContent = product.name;
    const details = document.createElement('p');
    details.textContent = [
      product.category,
      store.money(product.price_cents),
      product.published ? 'Publicado' : 'Oculto',
      product.stock_quantity == null ? 'Quantidade não informada' : product.stock_quantity + ' em estoque',
    ].join(' · ');
    copy.append(name, details);
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'secondary';
    edit.textContent = 'Editar';
    edit.setAttribute('aria-label', 'Editar ' + product.name);
    edit.addEventListener('click', () => openEditor(product));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Excluir';
    remove.setAttribute('aria-label', 'Excluir ' + product.name);
    remove.addEventListener('click', () => {
      if (busy || !window.confirm('Excluir permanentemente o produto “' + product.name + '”?')) return;
      run(async () => {
        result(await db.from('gc_products').delete().eq('id', product.id).select('id').single());
        inventory = inventory.filter((entry) => entry.id !== product.id);
        if (editId === product.id) closeEditor();
        renderInventory();
        notice('Produto excluído.');
      }, 'Não foi possível excluir o produto.');
    });
    item.append(copy, edit, remove);
    return item;
  });
  byId('inventory').replaceChildren(...entries);
}

function closeEditor() {
  editor.hidden = true;
  editor.reset();
  editId = null;
  newId = null;
  pendingPhoto = null;
  currentPhoto = '';
  refreshPhotoPreview();
}

function openEditor(product) {
  if (busy) return;
  closeEditor();
  editId = product?.id ?? null;
  newId = editId ?? crypto.randomUUID();
  byId('editor-title').textContent = product ? 'Editar produto' : 'Novo produto';
  currentPhoto = store.photo(product?.image_path);
  byId('remove-photo-option').hidden = !currentPhoto;
  if (product) {
    for (const key of ['name', 'category', 'description']) editor.elements.namedItem(key).value = product[key];
    editor.elements.namedItem('price').value = product.price_cents == null ? '' : (product.price_cents / 100).toFixed(2).replace('.', ',');
    editor.elements.namedItem('stock_quantity').value = product.stock_quantity ?? '';
    editor.elements.namedItem('published').checked = product.published;
  }
  refreshPhotoPreview();
  editor.hidden = false;
  editor.elements.namedItem('name').focus();
}

function phoneNumber(raw, label) {
  if (!raw) return '';
  if (!/^\+?[\d\s().-]+$/.test(raw)) throw new Error(label + ' deve conter apenas o número com DDI e DDD.');
  const digits = raw.replace(/\D/g, '');
  if (!/^[1-9]\d{7,14}$/.test(digits)) throw new Error('Confira o DDI e o DDD do campo ' + label + '.');
  return digits;
}

function priceInCents(input) {
  const raw = input.trim();
  if (!raw) return null;
  if (raw.includes(',') && !/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(raw)) {
    throw new Error('Digite o preço no formato 1499,90.');
  }
  const value = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(value)) throw new Error('Digite o preço no formato 1499,90.');
  const [reais, cents = ''] = value.split('.');
  return Number(reais) * 100 + Number(cents.padEnd(2, '0'));
}

function photoIsValid(file) {
  return Object.hasOwn(photoExtensions, file.type) && file.size > 0 && file.size <= 5 * 1024 * 1024;
}

function refreshPhotoPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  const file = photoInput.files[0];
  previewUrl = file && photoIsValid(file) ? URL.createObjectURL(file) : '';
  const image = byId('photo-preview');
  const src = previewUrl || (removePhoto.checked ? '' : currentPhoto);
  image.hidden = !src;
  if (src) image.src = src;
  else image.removeAttribute('src');
}

photoInput.addEventListener('change', () => {
  if (photoInput.files[0] && !photoIsValid(photoInput.files[0])) {
    photoInput.value = '';
    notice('Escolha uma imagem JPG, PNG ou WebP com até 5 MB.', true);
  } else if (photoInput.files[0]) {
    removePhoto.checked = false;
    notice('');
  }
  refreshPhotoPreview();
});

removePhoto.addEventListener('change', () => {
  if (removePhoto.checked) photoInput.value = '';
  refreshPhotoPreview();
});

async function uploadPhoto(file) {
  if (!photoIsValid(file)) throw new Error('Escolha uma imagem JPG, PNG ou WebP com até 5 MB.');
  if (pendingPhoto?.file === file) return pendingPhoto.path;
  const path = crypto.randomUUID() + '.' + photoExtensions[file.type];
  result(await db.storage.from(store.bucket).upload(path, file, { upsert: false, contentType: file.type }));
  pendingPhoto = { file, path };
  return path;
}

login.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!db) return;
  const values = new FormData(login);
  run(async () => {
    const { data, error } = await db.auth.signInWithPassword({ email: values.get('email').trim(), password: values.get('password') });
    if (error) {
      notice('Não foi possível entrar. Confira o e-mail e a senha.', true);
      return;
    }
    login.reset();
    await openWorkspace(data.user);
  }, 'Não foi possível carregar o painel. Confira a configuração do Supabase.');
});

byId('logout').addEventListener('click', () => {
  run(async () => {
    result(await db.auth.signOut({ scope: 'local' }));
    showLogin();
  }, 'Não foi possível sair. Tente novamente.');
});

settings.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!db) return;
  const values = Object.fromEntries([...new FormData(settings)].map(([key, value]) => [key, value.trim()]));
  run(async () => {
    if (!values.name) throw new Error('Digite o nome da loja.');
    values.whatsapp = phoneNumber(values.whatsapp, 'WhatsApp');
    values.phone = phoneNumber(values.phone, 'Telefone');
    values.instagram = values.instagram.replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{0,30}$/.test(values.instagram)) throw new Error('Digite apenas o usuário do Instagram.');
    const record = result(await db.from('gc_store').update(values).eq('id', 1).select('name').single());
    byId('shop-name').textContent = record.name;
    notice('Dados salvos. As mudanças aparecem ao abrir ou recarregar a vitrine.');
  }, 'Não foi possível salvar os dados da loja.');
});

byId('new-product').addEventListener('click', () => openEditor(null));
byId('cancel-product').addEventListener('click', () => { if (!busy) closeEditor(); });

editor.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!db || !newId) return;
  const values = new FormData(editor);
  run(async () => {
    const quantity = values.get('stock_quantity').trim();
    if (!/^\d{1,6}$/.test(quantity)) throw new Error('Informe uma quantidade inteira de 0 a 999.999.');
    const stock = Number(quantity);
    const product = {
      name: values.get('name').trim(),
      category: values.get('category'),
      description: values.get('description').trim(),
      price_cents: priceInCents(values.get('price')),
      stock_quantity: stock,
      available: stock > 0,
      published: values.has('published'),
    };
    if (!product.name) throw new Error('Digite o nome do produto.');
    const file = values.get('photo');
    if (file?.size) product.image_path = await uploadPhoto(file);
    else if (values.has('remove_photo')) product.image_path = null;
    const request = editId
      ? db.from('gc_products').update(product).eq('id', editId)
      : db.from('gc_products').upsert({ id: newId, ...product });
    const saved = result(await request.select('*').single());
    inventory = [saved, ...inventory.filter((entry) => entry.id !== saved.id)];
    closeEditor();
    renderInventory();
    notice(saved.published ? 'Produto salvo e publicado na vitrine.' : 'Produto salvo. Ele está oculto na vitrine.');
  }, 'Não foi possível salvar o produto. Confira sua conexão e tente novamente.');
});

if (!db) {
  notice('Painel aguardando a configuração do Supabase. Siga o guia que acompanha o site.', true);
} else {
  run(async () => {
    showLogin();
    const { session } = result(await db.auth.getSession());
    if (session?.user) await openWorkspace(session.user);
  }, 'Não foi possível carregar o painel. Confira a configuração e recarregue a página.');
}
