// Mesmos comandos do banco do celular (database.js), mas guardando na nuvem (Supabase).
import { splitNotePhotos } from '../utils/analysis.js';
import { ensureSession, friendlyError, isNetworkError } from '../cloud/client.js';
import { loadSnapshot, saveSnapshot } from './snapshot.js';

const num = (v) => (v === null || v === undefined ? 0 : Number(v));

export const productFromRow = (r, photo = null) => ({
  id: r.id,
  name: r.name,
  minQty: num(r.min_qty),
  currentQty: num(r.current_qty),
  preferredBrand: r.preferred_brand ?? '',
  packageSize: r.package_size ?? '',
  kind: r.kind ?? 'insumo',
  color: r.color ?? '',
  code: r.code ?? '',
  purchaseType: r.purchase_type ?? '',
  photo,
  createdAt: Date.parse(r.created_at),
});

const PRODUCT_COLUMNS = {
  name: 'name',
  minQty: 'min_qty',
  currentQty: 'current_qty',
  preferredBrand: 'preferred_brand',
  packageSize: 'package_size',
  kind: 'kind',
  color: 'color',
  code: 'code',
  purchaseType: 'purchase_type',
};

export function productToRow(data) {
  const row = {};
  for (const [key, column] of Object.entries(PRODUCT_COLUMNS)) {
    if (data[key] !== undefined) row[column] = data[key];
  }
  return row;
}

export const purchaseFromRow = (r) => ({
  id: r.id,
  productId: r.product_id,
  productName: r.product_name,
  brand: r.brand ?? '',
  packageSize: r.package_size ?? '',
  supplierId: r.supplier_id,
  supplierName: r.supplier_name,
  noteNumber: r.note_number ?? '',
  receiptId: r.receipt_id,
  qty: num(r.qty),
  unitCost: num(r.unit_cost),
  total: num(r.total),
  date: r.date,
});

export const supplierFromRow = (r) => ({ id: r.id, name: r.name, excludedBrands: r.excluded_brands ?? [] });

export const usageFromRow = (r) => ({
  id: r.id,
  productId: r.product_id,
  productName: r.product_name,
  qty: num(r.qty),
  date: r.date,
  createdAt: Date.parse(r.created_at),
  createdBy: r.created_by ?? null,
  stockDrop: r.stock_drop === null || r.stock_drop === undefined ? null : Number(r.stock_drop),
});

// Só os campos que a função de editar compra entende.
export function purchaseChanges(changes) {
  const keys = ['productId', 'qty', 'unitCost', 'date', 'brand', 'packageSize', 'noteNumber', 'supplierId', 'supplierName'];
  const out = {};
  for (const k of keys) if (changes[k] !== undefined) out[k] = changes[k];
  return out;
}

const chunks = (list, size) => {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

const CABINET_TIMEOUT_MS = 15000;

export function createRemoteStore(sb, shopId, cacheName = 'shop') {
  const productPhotos = new Map(); // id -> { updatedAt, photo }
  const notePhotos = new Map(); // receiptId -> photo
  const snapshotKey = `${cacheName}-${shopId}`;

  async function must(query) {
    await ensureSession();
    const { data, error } = await query;
    if (error) throw new Error(friendlyError(error));
    return data;
  }

  // O Supabase devolve no máximo 1000 linhas por vez: busca em páginas.
  async function selectAll(table, columns, orderBy) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const rows = await must(
        sb.from(table).select(columns).eq('shop_id', shopId).order(orderBy).range(from, from + 999),
      );
      out.push(...rows);
      if (rows.length < 1000) return out;
    }
  }

  // Fotos são pesadas: só baixa as que ainda não estão no celular ou que mudaram.
  async function syncProductPhotos() {
    const index = await selectAll('product_photos', 'product_id, updated_at', 'product_id');
    const present = new Set(index.map((r) => r.product_id));
    for (const id of productPhotos.keys()) if (!present.has(id)) productPhotos.delete(id);
    const stale = index.filter((r) => productPhotos.get(r.product_id)?.updatedAt !== r.updated_at).map((r) => r.product_id);
    for (const ids of chunks(stale, 10)) {
      const rows = await must(sb.from('product_photos').select('product_id, photo, updated_at').in('product_id', ids));
      for (const r of rows) productPhotos.set(r.product_id, { updatedAt: r.updated_at, photo: r.photo });
    }
  }

  async function syncNotePhotos() {
    const index = await selectAll('note_photos', 'receipt_id', 'receipt_id');
    const present = new Set(index.map((r) => r.receipt_id));
    for (const id of notePhotos.keys()) if (!present.has(id)) notePhotos.delete(id);
    const missing = [...present].filter((id) => !notePhotos.has(id));
    for (const ids of chunks(missing, 10)) {
      const rows = await must(
        sb.from('note_photos').select('receipt_id, photo').eq('shop_id', shopId).in('receipt_id', ids),
      );
      for (const r of rows) notePhotos.set(r.receipt_id, r.photo);
    }
  }

  function seedFromSnapshot(snap) {
    for (const [id, entry] of snap?.productPhotos ?? []) productPhotos.set(id, entry);
    for (const n of snap?.data?.notePhotos ?? []) notePhotos.set(n.receiptId, n.photo);
  }

  let seeded = false;

  async function fetchAll() {
    const [products, purchases, suppliers, usage, members] = await Promise.all([
      selectAll('products', '*', 'id'),
      selectAll('purchases', '*', 'id'),
      selectAll('suppliers', '*', 'id'),
      selectAll('usage', '*', 'id'),
      selectAll('shop_members', 'user_id, name', 'user_id'),
    ]);
    await Promise.all([syncProductPhotos(), syncNotePhotos()]);
    return {
      products: products.map((r) => productFromRow(r, productPhotos.get(r.id)?.photo ?? null)),
      purchases: purchases.map(purchaseFromRow),
      suppliers: suppliers.map(supplierFromRow),
      usage: usage.map(usageFromRow),
      members: members.map((m) => ({ userId: m.user_id, name: m.name })),
      notePhotos: [...notePhotos].map(([receiptId, photo]) => ({ receiptId, photo })),
    };
  }

  async function rpc(name, args) {
    return must(sb.rpc(name, args));
  }

  // Retiradas do armário: guarda o código do erro para a fila saber se adianta tentar de novo.
  async function cabinetRpc(name, args) {
    await ensureSession();
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), CABINET_TIMEOUT_MS);
    const { error } = await sb.rpc(name, args).abortSignal(stop.signal);
    clearTimeout(timer);
    if (error) throw Object.assign(new Error(friendlyError(error)), { code: error.code });
  }

  async function setProductPhoto(id, photo) {
    if (photo === undefined || productPhotos.get(id)?.photo === (photo ?? undefined)) return;
    if (photo) {
      await must(
        sb.from('product_photos').upsert({ product_id: id, shop_id: shopId, photo, updated_at: new Date().toISOString() }),
      );
    } else {
      await must(sb.from('product_photos').delete().eq('product_id', id));
    }
  }

  const store = {
    cloud: true,

    // Busca tudo na nuvem. Sem internet, devolve a última cópia guardada no celular.
    async loadAll() {
      if (!seeded) {
        seeded = true;
        seedFromSnapshot(await loadSnapshot(snapshotKey));
      }
      try {
        const data = await fetchAll();
        saveSnapshot(snapshotKey, { savedAt: Date.now(), data, productPhotos: [...productPhotos] });
        return { ...data, offline: false };
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        const snap = await loadSnapshot(snapshotKey);
        if (!snap) throw error;
        return { ...snap.data, offline: true, savedAt: snap.savedAt };
      }
    },

    // Última cópia guardada no aparelho, sem esperar a internet. Null se nunca abriu com internet.
    async loadCached() {
      const snap = await loadSnapshot(snapshotKey);
      return snap ? { ...snap.data, offline: true, savedAt: snap.savedAt } : null;
    },

    subscribe(onChange) {
      const channel = sb.channel(`oficina-${shopId}-${Math.random().toString(36).slice(2)}`);
      for (const table of ['products', 'product_photos', 'suppliers', 'purchases', 'note_photos', 'usage']) {
        const filter = `shop_id=eq.${shopId}`;
        channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, onChange);
        channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter }, onChange);
        // O Supabase não filtra exclusões por oficina (só manda o id apagado): escuta todas.
        channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, onChange);
      }
      channel.subscribe();
      return () => sb.removeChannel(channel);
    },

    async addProduct(data) {
      const row = await must(
        sb.from('products').insert({ ...productToRow(data), shop_id: shopId }).select('id').single(),
      );
      if (data.photo) await setProductPhoto(row.id, data.photo);
      return row.id;
    },

    async updateProduct(id, changes) {
      const row = productToRow(changes);
      if (Object.keys(row).length > 0) {
        await must(sb.from('products').update({ ...row, updated_at: new Date().toISOString() }).eq('id', id));
      }
      if ('photo' in changes) await setProductPhoto(id, changes.photo);
    },

    deleteProduct: async (id) => {
      await must(sb.from('products').delete().eq('id', id));
    },

    setStock: (id, value, date) => rpc('change_stock', { p_product: id, p_value: value, p_is_delta: false, p_date: date }),
    adjustStock: (id, delta, date) => rpc('change_stock', { p_product: id, p_value: delta, p_is_delta: true, p_date: date }),

    deleteUsage: (id) => rpc('delete_usage', { p_id: id }),

    cabinetTake: ({ id, productId, qty, at, date }) =>
      cabinetRpc('cabinet_take', { p_id: id, p_product: productId, p_qty: qty, p_at: at, p_date: date }),
    cabinetReturn: ({ id, productId, qty, at, date }) =>
      cabinetRpc('cabinet_return', { p_id: id, p_product: productId, p_qty: qty, p_at: at, p_date: date }),
    cabinetUndo: (id) => cabinetRpc('cabinet_undo', { p_id: id }),

    addSupplier: async ({ name, excludedBrands = [] }) => {
      const row = await must(
        sb.from('suppliers').insert({ shop_id: shopId, name, excluded_brands: excludedBrands }).select('id').single(),
      );
      return row.id;
    },

    updateSupplier: async (id, changes) => {
      const row = {};
      if (changes.name !== undefined) row.name = changes.name;
      if (changes.excludedBrands !== undefined) row.excluded_brands = changes.excludedBrands;
      await must(sb.from('suppliers').update(row).eq('id', id));
    },

    deleteSupplier: async (id) => {
      await must(sb.from('suppliers').delete().eq('id', id));
    },

    addPurchases: ({ date, supplierId = null, supplierName = null, photo = null, noteNumber = '', items }) =>
      rpc('add_purchases', {
        p_shop: shopId,
        p_date: date,
        p_supplier_id: supplierId,
        p_supplier_name: supplierName,
        p_note: noteNumber,
        p_photo: photo,
        p_items: items.map(({ productId, qty, unitCost, brand = '', packageSize = '' }) => ({
          productId,
          qty,
          unitCost,
          brand,
          packageSize,
        })),
      }),

    addPurchase: (data) => store.addPurchases({ ...data, items: [data] }),

    updatePurchase: (id, changes) => rpc('update_purchase', { p_id: id, p_changes: purchaseChanges(changes) }),

    deletePurchase: (id) => rpc('delete_purchase', { p_id: id }),

    async exportAll() {
      const data = await fetchAll();
      return {
        version: 3,
        exportedAt: new Date().toISOString(),
        products: data.products,
        history: data.purchases,
        suppliers: data.suppliers,
        notePhotos: data.notePhotos,
        usage: data.usage,
      };
    },

    // Substitui os dados da oficina. Fotos sobem depois, em partes pequenas.
    async importAll(data, onProgress = () => {}) {
      if (!Array.isArray(data?.products) || !Array.isArray(data?.history)) {
        throw new Error('Arquivo de backup inválido.');
      }
      const { rows, photos } = splitNotePhotos(data.history);
      const allNotePhotos = [...(Array.isArray(data.notePhotos) ? data.notePhotos : []), ...photos];
      const productsWithoutPhoto = data.products.map(({ photo, ...rest }) => rest);
      onProgress('Enviando produtos e compras...');
      const result = await rpc('import_backup', {
        p_shop: shopId,
        p_data: {
          products: productsWithoutPhoto,
          history: rows,
          suppliers: Array.isArray(data.suppliers) ? data.suppliers : [],
          usage: Array.isArray(data.usage) ? data.usage : [],
        },
      });
      productPhotos.clear();
      notePhotos.clear();

      const idMap = result?.products ?? {};
      const productUploads = data.products
        .filter((p) => p.photo && idMap[p.id])
        .map((p) => ({ product_id: idMap[p.id], shop_id: shopId, photo: p.photo, updated_at: new Date().toISOString() }));
      const seen = new Set();
      const noteUploads = allNotePhotos
        .filter((n) => n?.receiptId && n.photo && !seen.has(n.receiptId) && seen.add(n.receiptId))
        .map((n) => ({ shop_id: shopId, receipt_id: n.receiptId, photo: n.photo }));

      const total = productUploads.length + noteUploads.length;
      let done = 0;
      for (const part of chunks(productUploads, 5)) {
        onProgress(`Enviando fotos (${done} de ${total})...`);
        await must(sb.from('product_photos').upsert(part));
        done += part.length;
      }
      for (const part of chunks(noteUploads, 5)) {
        onProgress(`Enviando fotos (${done} de ${total})...`);
        await must(sb.from('note_photos').upsert(part));
        done += part.length;
      }
    },
  };

  return store;
}
