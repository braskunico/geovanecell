'use strict';

(() => {
  const store = window.GeovaneStore;
  if (!store.client) return;
  const db = store.client;
  const select = (id) => document.getElementById(id);
  const catalog = select('produtos');
  const list = select('catalog-list');
  const filter = select('catalog-filter');
  let inventory = [];
  let contacts = { instagram: 'https://www.instagram.com/geovane.cell_/' };

  function link(id, url) {
    const element = select(id);
    if (url) {
      element.href = url;
      element.removeAttribute('role');
      element.removeAttribute('aria-disabled');
    } else {
      element.removeAttribute('href');
      element.setAttribute('role', 'link');
      element.setAttribute('aria-disabled', 'true');
    }
    const unavailable = element.querySelector('.sr-only');
    if (unavailable) unavailable.hidden = Boolean(url);
  }

  function updateStore(settings) {
    for (const element of document.querySelectorAll('[data-store-name]')) element.textContent = settings.name;
    document.title = settings.name + ' | Aqui tem tudo o que você procura';
    select('store-tagline').textContent = settings.tagline;
    select('store-tagline').hidden = !settings.tagline;
    const details = [settings.address, settings.hours].filter(Boolean).join('\n');
    select('store-details').textContent = details;
    select('store-details').hidden = !details;

    contacts = {
      whatsapp: settings.whatsapp ? 'https://wa.me/' + settings.whatsapp : '',
      phone: settings.phone ? 'tel:+' + settings.phone : '',
      instagram: settings.instagram ? 'https://www.instagram.com/' + encodeURIComponent(settings.instagram) + '/' : '',
    };
    link('store-whatsapp', contacts.whatsapp);
    link('store-phone', contacts.phone);
    link('store-instagram', contacts.instagram);
    link('store-maps', settings.address ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(settings.address) : '');
  }

  function productCard(product) {
    const card = document.createElement('li');
    card.className = 'catalog-card';
    const imageUrl = store.photo(product.image_path);
    if (imageUrl) {
      const image = document.createElement('img');
      image.src = imageUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      card.append(image);
    }
    const copy = document.createElement('div');
    copy.className = 'catalog-copy';
    const title = document.createElement('h3');
    title.textContent = product.name;
    const price = document.createElement('p');
    price.className = 'catalog-price';
    price.textContent = store.money(product.price_cents);
    const state = document.createElement('p');
    state.className = 'catalog-state';
    state.textContent = product.category + ' · ' + (product.available ? 'Em estoque' : 'Sem estoque');
    copy.append(title, price, state);
    if (product.description) {
      const description = document.createElement('p');
      description.className = 'catalog-description';
      description.textContent = product.description;
      copy.append(description);
    }
    const contact = contacts.whatsapp
      ? contacts.whatsapp + '?text=' + encodeURIComponent('Olá! Gostaria de saber mais sobre ' + product.name + '.')
      : contacts.instagram || contacts.phone;
    if (contact) {
      const action = document.createElement('a');
      action.className = 'button button-outline';
      action.href = contact;
      action.textContent = 'Consultar produto';
      action.setAttribute('aria-label', 'Consultar ' + product.name);
      if (!contact.startsWith('tel:')) {
        action.target = '_blank';
        action.rel = 'noopener';
      }
      copy.append(action);
    }
    card.append(copy);
    return card;
  }

  function render() {
    const category = filter.value;
    const filtered = inventory.filter((item) => !category || item.category === category);
    list.replaceChildren(...filtered.map(productCard));
    select('catalog-empty').hidden = filtered.length > 0;
  }

  filter.addEventListener('change', render);

  async function load() {
    const settings = db.from('gc_store').select('*').eq('id', 1).maybeSingle();
    const [settingsResult, productsResult] = await Promise.allSettled([settings, store.products(true)]);
    if (settingsResult.status === 'fulfilled' && settingsResult.value.data) updateStore(settingsResult.value.data);
    if (productsResult.status !== 'fulfilled') return;
    inventory = productsResult.value;
    if (!inventory.length) return;
    catalog.hidden = false;
    select('catalog-nav').hidden = false;
    for (const categoryLink of document.querySelectorAll('.category')) {
      const category = categoryLink.lastElementChild.textContent.trim();
      if (!inventory.some((product) => product.category === category)) continue;
      categoryLink.href = '#produtos';
      categoryLink.addEventListener('click', () => { filter.value = category; render(); });
    }
    render();
  }

  load();
})();
