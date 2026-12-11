'use strict';

(() => {
  const config = window.GEOVANE_CONFIG ?? {};
  let client = null;
  try {
    const url = new URL(config.supabaseUrl);
    if (url.protocol === 'https:' && /^sb_publishable_[\w-]+$/.test(config.supabasePublishableKey)) {
      client = window.supabase?.createClient(url.origin, config.supabasePublishableKey) ?? null;
    }
  } catch {
    // A vitrine continua disponível antes da configuração.
  }

  const bucket = 'gc-products';
  const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const money = (cents) => cents == null ? 'Consulte o preço' : currency.format(cents / 100);

  function photo(path) {
    return path && client ? client.storage.from(bucket).getPublicUrl(path).data.publicUrl : '';
  }

  async function products(publishedOnly) {
    const items = [];
    const pageSize = 100;
    for (let start = 0; ; start += pageSize) {
      let query = client.from('gc_products').select('*')
        .order('created_at', { ascending: false }).order('id')
        .range(start, start + pageSize - 1);
      if (publishedOnly) query = query.eq('published', true);
      const { data, error } = await query;
      if (error) throw error;
      items.push(...data);
      if (data.length < pageSize) return items;
    }
  }

  window.GeovaneStore = { client, bucket, money, photo, products };
})();
