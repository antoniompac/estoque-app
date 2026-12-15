import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Tabs from './components/Tabs.jsx';
import Segmented from './components/Segmented.jsx';
import ProductForm from './components/ProductForm.jsx';
import ProductList from './components/ProductList.jsx';
import PaintList from './components/PaintList.jsx';
import SandpaperForm from './components/SandpaperForm.jsx';
import SandpaperList from './components/SandpaperList.jsx';
import ShoppingList from './components/ShoppingList.jsx';
import PurchaseForm from './components/PurchaseForm.jsx';
import History from './components/History.jsx';
import Suppliers from './components/Suppliers.jsx';
import Report from './components/Report.jsx';
import Backup from './components/Backup.jsx';
import CloudSetup from './components/CloudSetup.jsx';
import Activity from './components/Activity.jsx';
import Team from './components/Team.jsx';
import TodayTakes from './components/TodayTakes.jsx';
import { itemsToBuy, today } from './utils/stock.js';
import { consumptionRates } from './utils/analysis.js';
import { isSandpaper } from './utils/sandpaper.js';
import { returnedQty, undoEffect } from './utils/activity.js';
import { formatQty } from './utils/numbers.js';
import { daysSinceBackup, exportBackup, protectStorage } from './utils/files.js';

const BACKUP_REMINDER_DAYS = 14;
const SLOW_MS = 2000;

// Em qual lista do Estoque cada produto aparece, e os textos de cada lista.
const viewOf = (product) => (product.kind === 'tinta' ? 'tinta' : isSandpaper(product) ? 'lixa' : 'insumo');
const VIEW_TEXT = {
  insumo: { add: 'Novo produto', edit: 'Editar produto', added: 'Produto adicionado!', updated: 'Produto atualizado!' },
  lixa: { add: 'Nova lixa', edit: 'Editar lixa', added: 'Lixa adicionada!', updated: 'Lixa atualizada!' },
  tinta: { add: 'Nova tinta', edit: 'Editar tinta', added: 'Tinta adicionada!', updated: 'Tinta atualizada!' },
};

function savedAtText(savedAt) {
  if (!savedAt) return '';
  const d = new Date(savedAt);
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? ` (de hoje, ${time})` : ` (de ${d.toLocaleDateString('pt-BR')}, ${time})`;
}

// store: banco deste celular ou da nuvem (escolhido no Root). cloud: dados da conta quando está na nuvem.
export default function App({ store, cloud = null, notice = '', onCloudReady, onSwitchAccount, onSignOut }) {
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState(false);
  const [savedAt, setSavedAt] = useState(null);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [usage, setUsage] = useState([]);
  const [members, setMembers] = useState([]);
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

  // Várias atualizações podem estar a caminho ao mesmo tempo: só vale a mais nova.
  const requested = useRef(0);
  const applied = useRef(0);

  const show = useCallback((data) => {
    setProducts(data.products);
    setPurchases(data.purchases);
    setSuppliers(data.suppliers);
    setUsage(data.usage);
    setMembers(data.members ?? []);
    setPhotos(new Map(data.notePhotos.map((x) => [x.receiptId, x.photo])));
    setOffline(Boolean(data.offline));
    setSavedAt(data.savedAt ?? null);
    setLoaded(true);
  }, []);

  const refresh = useCallback(async () => {
    const ticket = ++requested.current;
    const data = await store.loadAll();
    if (ticket < applied.current) return;
    applied.current = ticket;
    show(data);
  }, [store, show]);

  // Internet ruim: se a nuvem demora, abre com a última cópia e troca quando a resposta chegar.
  useEffect(() => {
    if (!store.cloud) return undefined;
    const timer = setTimeout(async () => {
      if (applied.current > 0) return;
      const data = await store.loadCached();
      if (data && applied.current === 0) show(data);
    }, SLOW_MS);
    return () => clearTimeout(timer);
  }, [store, show]);

  const refreshQuietly = useCallback(() => {
    refresh().catch((e) => {
      setError(e.message);
      setLoaded(true);
    });
  }, [refresh]);

  useEffect(() => {
    refreshQuietly();
    if (!store.cloud) protectStorage().then(setProtectedStorage);
  }, [store, refreshQuietly]);

  // Na nuvem: quando outra pessoa mexe, atualiza aqui também.
  useEffect(() => {
    if (!store.cloud) return undefined;
    let timer = null;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(refreshQuietly, 400);
    };
    const unsubscribe = store.subscribe(soon);
    const onVisible = () => {
      if (document.visibilityState === 'visible') soon();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', soon);
    window.addEventListener('focus', soon);
    return () => {
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', soon);
      window.removeEventListener('focus', soon);
    };
  }, [store, refreshQuietly]);

  const rates = useMemo(() => consumptionRates(usage, today()), [usage]);
  const toBuyCount = useMemo(() => itemsToBuy(products).length, [products]);

  function notify(text, ms = 2500) {
    setMessage(text);
    setTimeout(() => setMessage(''), ms);
  }

  useEffect(() => {
    if (notice) notify(notice, 5000);
  }, [notice]);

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
    const view = viewOf(data);
    const done = editing ? VIEW_TEXT[view].updated : VIEW_TEXT[view].added;
    const ok = await run(() => (editing ? store.updateProduct(editing.id, data) : store.addProduct(data)), done);
    if (ok) {
      // O nome decide a lista: uma lixa cadastrada em Insumos aparece em Lixas, então vai para lá.
      setStockView(view);
      if (editing) closeForm();
    }
    return ok;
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

  // Só o dono desfaz pelo histórico (na nuvem, o servidor também confere).
  function confirmUndo(what, item, delta) {
    const product = products.find((p) => p.id === item.productId);
    return window.confirm(`Desfazer ${what} de ${formatQty(Math.abs(item.qty))} ${item.productName}?\n\n${undoEffect(product, delta)}`);
  }

  function undoUsage(item) {
    const back = item.qty < 0;
    if (!confirmUndo(back ? 'a devolução' : 'a retirada', item, returnedQty(item))) return;
    run(() => store.deleteUsage(item.id), back ? 'Devolução desfeita!' : 'Retirada desfeita!');
  }

  function undoPurchase(item) {
    if (confirmUndo('a compra', item, -item.qty)) run(() => store.deletePurchase(item.id), 'Compra desfeita!');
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

  if (!loaded) return <div className="page"><p className="empty">Abrindo...</p></div>;

  const backupDays = daysSinceBackup();
  const backupLate =
    !cloud && products.length > 0 && (backupDays === null || backupDays >= BACKUP_REMINDER_DAYS);
  const hasData = products.length > 0 || purchases.length > 0;
  const isOwner = !cloud || cloud.role === 'owner';
  const shown = products.filter((p) => viewOf(p) === stockView);
  const viewText = VIEW_TEXT[stockView];

  return (
    <div className="page">
      <header className="header">
        <h1>Controle de Estoque</h1>
        {cloud && (
          <p className="header-sub">
            {cloud.shopName} · {cloud.name}
          </p>
        )}
      </header>

      <Tabs current={tab} onChange={goTo} badges={{ comprar: toBuyCount }} />

      {message && <div className="toast" role="status">{message}</div>}
      {error && <div className="alert">{error}</div>}
      {offline && (
        <div className="offline-bar" role="status">
          Sem internet: mostrando os dados da última vez{savedAtText(savedAt)}. Para salvar, conecte.
        </div>
      )}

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

            <TodayTakes usage={usage} members={members} date={today()} onUndo={isOwner ? undoUsage : null} />

            <Segmented
              options={[
                ['insumo', 'Insumos'],
                ['lixa', 'Lixas'],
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
                <h2>{editing ? viewText.edit : viewText.add}</h2>
                {stockView === 'lixa' && !editing ? (
                  <SandpaperForm products={products} onSave={saveProduct} />
                ) : (
                  <ProductForm
                    key={`${stockView}-${editing?.id ?? 'new'}`}
                    kind={stockView === 'tinta' ? 'tinta' : 'insumo'}
                    initial={editing}
                    onSave={saveProduct}
                    onCancel={closeForm}
                    onDelete={deleteProduct}
                  />
                )}
                {!editing && (
                  <button type="button" className="link" onClick={closeForm}>Fechar</button>
                )}
              </section>
            ) : (
              <button type="button" className="add-button" onClick={() => openForm(null)}>
                + {viewText.add}
              </button>
            )}

            {stockView === 'tinta' && <PaintList products={shown} onSet={setStock} onEdit={openForm} />}
            {stockView === 'lixa' && (
              <SandpaperList products={shown} rates={rates} onSet={setStock} onAdjust={adjustStock} onEdit={openForm} />
            )}
            {stockView === 'insumo' && (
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
                ...(isOwner ? [['historico', 'Histórico']] : []),
                ['equipe', 'Equipe'],
                ['backup', 'Backup'],
              ]}
              value={moreView}
              onChange={(v) => {
                setMoreView(v);
                setError('');
              }}
            />
            {moreView === 'fornecedores' && (
              <Suppliers
                suppliers={suppliers}
                purchases={purchases}
                onSave={saveSupplier}
                onDelete={deleteSupplier}
              />
            )}
            {moreView === 'historico' && isOwner && (
              <Activity
                usage={usage}
                purchases={purchases}
                members={members}
                today={today()}
                onUndoUsage={undoUsage}
                onUndoPurchase={undoPurchase}
              />
            )}
            {moreView === 'equipe' &&
              (cloud ? (
                <Team cloud={cloud} onSwitchAccount={onSwitchAccount} onSignOut={onSignOut} notify={notify} />
              ) : (
                <CloudSetup localStore={store} hasLocalData={hasData} onReady={onCloudReady} />
              ))}
            {moreView === 'backup' && (
              <Backup
                store={store}
                cloud={cloud}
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
