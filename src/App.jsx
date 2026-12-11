import { useCallback, useEffect, useState } from 'react';
import { openDB, createStore } from './db/database.js';
import Tabs from './components/Tabs.jsx';
import ProductForm from './components/ProductForm.jsx';
import ProductList from './components/ProductList.jsx';
import ShoppingList from './components/ShoppingList.jsx';
import PurchaseForm from './components/PurchaseForm.jsx';
import History from './components/History.jsx';
import Report from './components/Report.jsx';
import Backup from './components/Backup.jsx';

export default function App() {
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [tab, setTab] = useState('estoque');
  const [editing, setEditing] = useState(null);
  const [prefill, setPrefill] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!store) return;
    const [p, h] = await Promise.all([store.listProducts(), store.listPurchases()]);
    setProducts(p);
    setPurchases(h);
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

  function deleteProduct(product) {
    if (!window.confirm(`Apagar "${product.name}"? O histórico de compras é mantido.`)) return;
    run(() => store.deleteProduct(product.id), 'Produto apagado.');
  }

  function buyFromList(product) {
    setPrefill({ productId: product.id, qty: product.missing });
    setTab('compras');
  }

  function savePurchase(data) {
    run(() => store.addPurchase(data), 'Compra registrada!').then(() => setPrefill(null));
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
                initial={editing}
                onSave={saveProduct}
                onCancel={() => setEditing(null)}
              />
            </section>
            <ProductList
              products={products}
              onStock={(id, currentQty) => run(() => store.updateProduct(id, { currentQty }))}
              onEdit={setEditing}
              onDelete={deleteProduct}
            />
          </>
        )}

        {tab === 'comprar' && <ShoppingList products={products} onBuy={buyFromList} />}

        {tab === 'compras' && (
          <>
            <section className="card">
              <h2>Registrar compra</h2>
              <PurchaseForm
                key={prefill ? `${prefill.productId}-${prefill.qty}` : 'new'}
                products={products}
                prefill={prefill}
                onSave={savePurchase}
              />
            </section>
            <History purchases={purchases} />
          </>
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
