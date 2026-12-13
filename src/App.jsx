import { useCallback, useEffect, useState } from 'react';
import { openDB, createStore } from './db/database.js';
import Tabs from './components/Tabs.jsx';
import ProductForm from './components/ProductForm.jsx';
import ProductList from './components/ProductList.jsx';
import PaintList from './components/PaintList.jsx';
import ShoppingList from './components/ShoppingList.jsx';
import PurchaseForm from './components/PurchaseForm.jsx';
import History from './components/History.jsx';
import Suppliers from './components/Suppliers.jsx';
import Report from './components/Report.jsx';
import Backup from './components/Backup.jsx';

export default function App() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [tab, setTab] = useState('estoque');
  const [editing, setEditing] = useState(null);
  const [editingPaint, setEditingPaint] = useState(null);
  const [editingPurchase, setEditingPurchase] = useState(null);
  const [prefill, setPrefill] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!store) return;
    const [p, h, s] = await Promise.all([
      store.listProducts(),
      store.listPurchases(),
      store.listSuppliers(),
    ]);
    setProducts(p);
    setPurchases(h);
    setSuppliers(s);
  }, [store]);

  useEffect(() => {
    openDB()
      .then((db) => setStore(createStore(db)))
      .catch(() => setError('Não foi possível abrir o armazenamento deste navegador.'));
  }, []);

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, [refresh]);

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
    } catch (e) {
      setError(e.message);
    }
  }

  function saveProduct(data) {
    const done = editing ? 'Produto atualizado!' : 'Produto adicionado!';
    run(
      () => (editing ? store.updateProduct(editing.id, data) : store.addProduct(data)),
      done,
    ).then(() => setEditing(null));
  }

  function savePaint(data) {
    const done = editingPaint ? 'Tinta atualizada!' : 'Tinta adicionada!';
    run(
      () => (editingPaint ? store.updateProduct(editingPaint.id, data) : store.addProduct(data)),
      done,
    ).then(() => setEditingPaint(null));
  }

  function deleteProduct(product) {
    if (!window.confirm(`Apagar "${product.name}"? O histórico de compras é mantido.`)) return;
    run(() => store.deleteProduct(product.id), 'Produto apagado.');
  }

  function buyFromList(product) {
    setEditingPurchase(null);
    setPrefill({ productId: product.id, qty: product.missing });
    setTab('compras');
  }

  function savePurchase(data) {
    const done = data.id ? 'Compra atualizada!' : 'Compra registrada!';
    run(
      () => {
        if (data.id) return store.updatePurchase(data.id, data);
        if (data.multi) return store.addPurchases(data);
        return store.addPurchase(data);
      },
      done,
    ).then(() => {
      setPrefill(null);
      setEditingPurchase(null);
    });
  }

  function editPurchase(purchase) {
    setEditingPurchase(purchase);
    setPrefill(null);
    setTab('compras');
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

  if (!store && !error) return <div className="page"><p className="empty">Abrindo...</p></div>;

  return (
    <div className="page">
      <header className="header">
        <h1>Controle de Estoque</h1>
      </header>

      <Tabs
        current={tab}
        onChange={(t) => {
          setTab(t);
          setError('');
        }}
      />

      {message && <div className="toast">{message}</div>}
      {error && <div className="alert">{error}</div>}

      <main>
        {tab === 'estoque' && (
          <>
            <section className="card">
              <h2>{editing ? 'Editar produto' : 'Novo produto'}</h2>
              <ProductForm
                key={editing?.id ?? 'new'}
                kind="insumo"
                initial={editing}
                onSave={saveProduct}
                onCancel={() => setEditing(null)}
              />
            </section>
            <ProductList
              products={products.filter((p) => p.kind !== 'tinta')}
              onStock={(id, currentQty) => run(() => store.updateProduct(id, { currentQty }))}
              onEdit={setEditing}
              onDelete={deleteProduct}
            />
          </>
        )}

        {tab === 'tintas' && (
          <>
            <section className="card">
              <h2>{editingPaint ? 'Editar tinta' : 'Nova tinta'}</h2>
              <ProductForm
                key={editingPaint?.id ?? 'new'}
                kind="tinta"
                initial={editingPaint}
                onSave={savePaint}
                onCancel={() => setEditingPaint(null)}
              />
            </section>
            <PaintList
              products={products.filter((p) => p.kind === 'tinta')}
              onStock={(id, currentQty) => run(() => store.updateProduct(id, { currentQty }))}
              onEdit={setEditingPaint}
              onDelete={deleteProduct}
            />
          </>
        )}

        {tab === 'comprar' && (
          <ShoppingList products={products} suppliers={suppliers} onBuy={buyFromList} />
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
                prefill={prefill}
                initial={editingPurchase}
                onSave={savePurchase}
                onCancel={() => setEditingPurchase(null)}
              />
            </section>
            <History purchases={purchases} onEdit={editPurchase} onDelete={deletePurchase} />
          </>
        )}

        {tab === 'fornecedores' && (
          <Suppliers
            suppliers={suppliers}
            purchases={purchases}
            onSave={saveSupplier}
            onDelete={deleteSupplier}
          />
        )}

        {tab === 'relatorio' && <Report purchases={purchases} />}

        {tab === 'backup' && (
          <Backup
            store={store}
            onDone={(text) => run(async () => {}, text)}
            onError={setError}
            onRestored={refresh}
          />
        )}
      </main>
    </div>
  );
}
