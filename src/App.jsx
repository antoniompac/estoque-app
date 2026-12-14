import { useCallback, useEffect, useMemo, useState } from 'react';
import { openDB, createStore } from './db/database.js';
import Tabs from './components/Tabs.jsx';
import Segmented from './components/Segmented.jsx';
import ProductForm from './components/ProductForm.jsx';
import ProductList from './components/ProductList.jsx';
import PaintList from './components/PaintList.jsx';
import ShoppingList from './components/ShoppingList.jsx';
import PurchaseForm from './components/PurchaseForm.jsx';
import History from './components/History.jsx';
import Suppliers from './components/Suppliers.jsx';
import Report from './components/Report.jsx';
import Backup from './components/Backup.jsx';
import { itemsToBuy, today } from './utils/stock.js';
import { consumptionRates } from './utils/analysis.js';
import { daysSinceBackup, exportBackup, protectStorage } from './utils/files.js';

const BACKUP_REMINDER_DAYS = 14;

export default function App() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [usage, setUsage] = useState([]);
  const [photos, setPhotos] = useState(new Map());
  const [tab, setTab] = useState('estoque');
  const [stockView, setStockView] = useState('insumo');
  const [moreView, setMoreView] = useState('fornecedores');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [prefill, setPrefill] = useState(null);
  const [protectedStorage, setProtectedStorage] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!store) return;
    const [p, h, s, u, f] = await Promise.all([
      store.listProducts(),
      store.listPurchases(),
      store.listSuppliers(),
      store.listUsage(),
      store.listNotePhotos(),
    ]);
    setProducts(p);
    setPurchases(h);
    setSuppliers(s);
    setUsage(u);
    setPhotos(new Map(f.map((x) => [x.receiptId, x.photo])));
  }, [store]);

  useEffect(() => {
    openDB()
      .then((db) => setStore(createStore(db)))
      .catch(() => setError('Não foi possível abrir o armazenamento deste navegador.'));
    protectStorage().then(setProtectedStorage);
  }, []);

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [refresh]);

  const rates = useMemo(() => consumptionRates(usage, today()), [usage]);
  const toBuyCount = useMemo(() => itemsToBuy(products).length, [products]);

  function notify(text) {
    setMessage(text);
    setTimeout(() => setMessage(''), 2500);
  }

  async function run(action, okText) {
    setError('');
    try {
      await action();
      await refresh();
      if (okText) notify(okText);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }

  function goTo(next) {
    setTab(next);
    setError('');
    window.scrollTo(0, 0);
  }

  function openForm(product) {
    setEditing(product);
    setFormOpen(true);
    window.scrollTo(0, 0);
  }

  function closeForm() {
    setEditing(null);
    setFormOpen(false);
  }

  async function saveProduct(data) {
    const isPaint = data.kind === 'tinta';
    const done = editing
      ? isPaint ? 'Tinta atualizada!' : 'Produto atualizado!'
      : isPaint ? 'Tinta adicionada!' : 'Produto adicionado!';
    const ok = await run(() => (editing ? store.updateProduct(editing.id, data) : store.addProduct(data)), done);
    if (ok && editing) closeForm();
  }

  function deleteProduct(product) {
    if (!window.confirm(`Apagar "${product.name}"? O histórico de compras é mantido.`)) return;
    run(() => store.deleteProduct(product.id), 'Produto apagado.').then((ok) => ok && closeForm());
  }

  const setStock = (id, value) => run(() => store.setStock(id, value, today()));
  const adjustStock = (id, delta) => run(() => store.adjustStock(id, delta, today()));

  function buyFromList(product) {
    setEditingPurchase(null);
    setPrefill({ productId: product.id, qty: product.missing });
    goTo('compras');
  }

  async function savePurchase(data) {
    const done = data.id ? 'Compra atualizada!' : 'Compra registrada!';
    const ok = await run(() => {
      if (data.id) return store.updatePurchase(data.id, data);
      if (data.multi) return store.addPurchases(data);
      return store.addPurchase(data);
    }, done);
    if (ok) {
      setPrefill(null);
      setEditingPurchase(null);
    }
  }

  function editPurchase(purchase) {
    setEditingPurchase(purchase);
    setPrefill(null);
    window.scrollTo(0, 0);
  }

  function deletePurchase(purchase) {
    if (!window.confirm('Apagar esta compra do histórico? O estoque volta ao valor anterior.')) return;
    run(() => store.deletePurchase(purchase.id), 'Compra apagada.');
  }

  function saveSupplier(id, data) {
    run(
      () => (id ? store.updateSupplier(id, data) : store.addSupplier(data)),
      id ? 'Fornecedor atualizado!' : 'Fornecedor adicionado!',
    );
  }

  function deleteSupplier(supplier) {
    if (!window.confirm(`Apagar "${supplier.name}"? O histórico de compras é mantido.`)) return;
    run(() => store.deleteSupplier(supplier.id), 'Fornecedor apagado.');
  }

  async function backupNow() {
    setError('');
    try {
      if (await exportBackup(store)) notify('Backup feito!');
      await refresh();
    } catch {
      setError('Não foi possível gerar o backup.');
    }
  }

  if (!store && !error) return <div className="page"><p className="empty">Abrindo...</p></div>;

  const backupDays = daysSinceBackup();
  const backupLate =
    products.length > 0 && (backupDays === null || backupDays >= BACKUP_REMINDER_DAYS);
  const isPaint = stockView === 'tinta';
  const shown = products.filter((p) => (isPaint ? p.kind === 'tinta' : p.kind !== 'tinta'));

  return (
    <div className="page">
      <header className="header">
        <h1>Controle de Estoque</h1>
      </header>

      <Tabs current={tab} onChange={goTo} badges={{ comprar: toBuyCount }} />

      {message && <div className="toast" role="status">{message}</div>}
      {error && <div className="alert">{error}</div>}

      <main>
        {tab === 'estoque' && (
          <>
            {backupLate && (
              <div className="notice">
                <span>
                  {backupDays === null ? 'Você ainda não fez backup.' : `Último backup há ${backupDays} dias.`} Se o
                  celular quebrar ou for trocado, os dados se perdem.
                </span>
                <button className="primary" onClick={backupNow}>Fazer backup</button>
              </div>
            )}

            <Segmented
              options={[
                ['insumo', 'Insumos'],
                ['tinta', 'Tintas'],
              ]}
              value={stockView}
              onChange={(v) => {
                setStockView(v);
                closeForm();
              }}
            />

            {formOpen ? (
              <section className="card">
                <h2>{editing ? (isPaint ? 'Editar tinta' : 'Editar produto') : isPaint ? 'Nova tinta' : 'Novo produto'}</h2>
                <ProductForm
                  key={`${stockView}-${editing?.id ?? 'new'}`}
                  kind={stockView}
                  initial={editing}
                  onSave={saveProduct}
                  onCancel={closeForm}
                  onDelete={deleteProduct}
                />
                {!editing && (
                  <button type="button" className="link" onClick={closeForm}>Fechar</button>
                )}
              </section>
            ) : (
              <button type="button" className="add-button" onClick={() => openForm(null)}>
                + {isPaint ? 'Nova tinta' : 'Novo produto'}
              </button>
            )}

            {isPaint ? (
              <PaintList products={shown} onSet={setStock} onEdit={openForm} />
            ) : (
              <ProductList products={shown} rates={rates} onSet={setStock} onAdjust={adjustStock} onEdit={openForm} />
            )}
          </>
        )}

        {tab === 'comprar' && (
          <ShoppingList products={products} suppliers={suppliers} rates={rates} onBuy={buyFromList} />
        )}

        {tab === 'compras' && (
          <>
            <section className="card">
              <h2>{editingPurchase ? 'Editar compra' : 'Registrar compra'}</h2>
              <PurchaseForm
                key={editingPurchase?.id ?? (prefill ? `${prefill.productId}-${prefill.qty}` : 'new')}
                products={products}
                suppliers={suppliers}
                purchases={purchases}
                photos={photos}
                prefill={prefill}
                initial={editingPurchase}
                onSave={savePurchase}
                onCancel={() => setEditingPurchase(null)}
              />
            </section>
            <History purchases={purchases} photos={photos} onEdit={editPurchase} onDelete={deletePurchase} />
          </>
        )}

        {tab === 'relatorio' && (
          <Report purchases={purchases} products={products} usage={usage} onError={setError} />
        )}

        {tab === 'mais' && (
          <>
            <Segmented
              options={[
                ['fornecedores', 'Fornecedores'],
                ['backup', 'Backup'],
              ]}
              value={moreView}
              onChange={setMoreView}
            />
            {moreView === 'fornecedores' && (
              <Suppliers
                suppliers={suppliers}
                purchases={purchases}
                onSave={saveSupplier}
                onDelete={deleteSupplier}
              />
            )}
            {moreView === 'backup' && (
              <Backup
                store={store}
                protectedStorage={protectedStorage}
                onExport={backupNow}
                onError={setError}
                onRestored={async (text) => {
                  await refresh();
                  notify(text);
                }}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
