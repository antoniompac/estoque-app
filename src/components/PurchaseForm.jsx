import { useState } from 'react';
import { brandsForProduct, formatBRL, priceInsight, sizesForProduct, today } from '../utils/stock.js';
import { compressImage } from '../utils/image.js';
import { formatQty, parseQty, toInputText } from '../utils/numbers.js';

function formatDateShort(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function EditForm({ products, suppliers, purchases, photo, initial, onSave, onCancel }) {
  const [productId, setProductId] = useState(initial.productId);
  const [supplierId, setSupplierId] = useState(initial.supplierId ?? '');
  const [brand, setBrand] = useState(initial.brand ?? '');
  const [packageSize, setPackageSize] = useState(initial.packageSize ?? '');
  const [qty, setQty] = useState(toInputText(initial.qty));
  const [unitCost, setUnitCost] = useState(toInputText(initial.unitCost));
  const [date, setDate] = useState(initial.date);
  const [noteNumber, setNoteNumber] = useState(initial.noteNumber ?? '');
  const [problem, setProblem] = useState('');

  const total = (parseQty(qty) || 0) * (parseQty(unitCost) || 0);
  const brandOptions = brandsForProduct(purchases, Number(productId));
  const sizeOptions = sizesForProduct(purchases, Number(productId));
  const productGone = !products.some((p) => p.id === Number(productId));

  function submit(e) {
    e.preventDefault();
    if (!productId) return setProblem('Escolha um produto.');
    if (!(parseQty(qty) > 0)) return setProblem('A quantidade precisa ser maior que zero.');
    if (Number.isNaN(parseQty(unitCost))) return setProblem('Informe o preço unitário (ex: 45,90).');
    if (!date) return setProblem('Informe a data.');
    const supplier = suppliers.find((s) => s.id === Number(supplierId));
    onSave({
      id: initial.id,
      productId: Number(productId),
      qty: parseQty(qty),
      unitCost: parseQty(unitCost),
      date,
      brand: brand.trim(),
      packageSize: packageSize.trim(),
      noteNumber: noteNumber.trim(),
      supplierId: supplierId ? Number(supplierId) : null,
      supplierName: supplier?.name ?? null,
      receiptId: initial.receiptId ?? null,
    });
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>
        Produto
        <select value={productId} onChange={(e) => setProductId(e.target.value)}>
          {productGone && <option value={initial.productId}>{initial.productName} (apagado)</option>}
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          Marca (opcional)
          <input
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Qualquer marca"
            list="brand-options-edit"
          />
          <datalist id="brand-options-edit">
            {brandOptions.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        <label>
          Tamanho (opcional)
          <input
            value={packageSize}
            onChange={(e) => setPackageSize(e.target.value)}
            placeholder="Ex: 5 litros, 18x40"
            list="size-options-edit"
          />
          <datalist id="size-options-edit">
            {sizeOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label>
          Fornecedor
          <select value={supplierId ?? ''} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <label>
          Quantidade
          <input type="text" inputMode="decimal" autoComplete="off" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label>
          Preço unitário (R$)
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
          />
        </label>
      </div>
      <div className="row">
        <label>
          Data
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Nº da nota
          <input value={noteNumber} onChange={(e) => setNoteNumber(e.target.value)} placeholder="Opcional" />
        </label>
      </div>
      {photo && <img src={photo} alt="Foto da nota" className="receipt-preview" />}

      <p className="total">Total: {formatBRL(total)}</p>
      {problem && <p className="alert">{problem}</p>}
      <div className="row">
        <button type="submit" className="primary">Salvar</button>
        <button type="button" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}

export default function PurchaseForm({ products, suppliers, purchases, photos, prefill, initial, onSave, onCancel }) {
  if (products.length === 0) {
    return <p className="empty">Cadastre um produto na aba Estoque primeiro.</p>;
  }

  if (initial) {
    return (
      <EditForm
        products={products}
        suppliers={suppliers}
        purchases={purchases}
        photo={initial.receiptId ? photos.get(initial.receiptId) : null}
        initial={initial}
        onSave={onSave}
        onCancel={onCancel}
      />
    );
  }

  return (
    <NewPurchaseForm products={products} suppliers={suppliers} purchases={purchases} prefill={prefill} onSave={onSave} />
  );
}

function NewPurchaseForm({ products, suppliers, purchases, prefill, onSave }) {
  const [date, setDate] = useState(today());
  const [supplierId, setSupplierId] = useState('');
  const [noteNumber, setNoteNumber] = useState('');
  const [photo, setPhoto] = useState(null);
  const [cart, setCart] = useState([]);

  const initialProductId = prefill?.productId ?? products[0]?.id ?? '';
  const initialProduct = products.find((p) => p.id === Number(initialProductId));
  const [productId, setProductId] = useState(initialProductId);
  const [brand, setBrand] = useState(initialProduct?.preferredBrand ?? '');
  const [packageSize, setPackageSize] = useState(initialProduct?.packageSize ?? '');
  const [qty, setQty] = useState(toInputText(prefill?.qty));
  const [unitCost, setUnitCost] = useState('');
  const [problem, setProblem] = useState('');

  const cartTotal = cart.reduce((sum, item) => sum + item.qty * item.unitCost, 0);
  const brandOptions = brandsForProduct(purchases, Number(productId));
  const sizeOptions = sizesForProduct(purchases, Number(productId));
  const insight = priceInsight(purchases, Number(productId), brand.trim());

  function handleProductChange(e) {
    const id = e.target.value;
    setProductId(id);
    const product = products.find((p) => p.id === Number(id));
    setBrand(product?.preferredBrand ?? '');
    setPackageSize(product?.packageSize ?? '');
  }

  async function handlePhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    try {
      setPhoto(await compressImage(file));
    } catch {
      setProblem('Não consegui processar essa foto.');
    }
  }

  function addItem() {
    if (!productId) return setProblem('Escolha um produto.');
    if (!(parseQty(qty) > 0)) return setProblem('A quantidade precisa ser maior que zero.');
    if (Number.isNaN(parseQty(unitCost))) return setProblem('Informe o preço unitário (ex: 45,90).');
    setProblem('');
    const product = products.find((p) => p.id === Number(productId));
    setCart((c) => [
      ...c,
      {
        key: `${Date.now()}-${Math.random()}`,
        productId: Number(productId),
        productName: product?.name ?? '',
        brand: brand.trim(),
        packageSize: packageSize.trim(),
        qty: parseQty(qty),
        unitCost: parseQty(unitCost),
      },
    ]);
    setBrand('');
    setPackageSize('');
    setQty('');
    setUnitCost('');
  }

  function removeItem(key) {
    setCart((c) => c.filter((item) => item.key !== key));
  }

  function finish() {
    if (cart.length === 0) return setProblem('Adicione ao menos um item.');
    if (!date) return setProblem('Informe a data.');
    setProblem('');
    const supplier = suppliers.find((s) => s.id === Number(supplierId));
    onSave({
      multi: true,
      date,
      noteNumber: noteNumber.trim(),
      supplierId: supplierId ? Number(supplierId) : null,
      supplierName: supplier?.name ?? null,
      photo,
      items: cart.map(({ productId, brand, packageSize, qty, unitCost }) => ({
        productId,
        brand,
        packageSize,
        qty,
        unitCost,
      })),
    });
    setCart([]);
    setPhoto(null);
    setNoteNumber('');
  }

  return (
    <div className="form">
      <div className="row">
        <label>
          Fornecedor
          <select value={supplierId ?? ''} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">—</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <label>
          Data
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label>
        Nº da nota (opcional)
        <input value={noteNumber} onChange={(e) => setNoteNumber(e.target.value)} placeholder="Ex: Reserva 0045112" />
      </label>
      <label>
        Foto da nota (opcional, vale para todos os itens)
        <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
      </label>
      {photo && <img src={photo} alt="Foto da nota" className="receipt-preview" />}

      <hr />
      <h3>Adicionar item</h3>
      <label>
        Produto
        <select value={productId} onChange={handleProductChange}>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <div className="row">
        <label>
          Marca (opcional)
          <input
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Qualquer marca"
            list="brand-options-new"
          />
          <datalist id="brand-options-new">
            {brandOptions.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
        </label>
        <label>
          Tamanho (opcional)
          <input
            value={packageSize}
            onChange={(e) => setPackageSize(e.target.value)}
            placeholder="Ex: 5 litros, 18x40"
            list="size-options-new"
          />
          <datalist id="size-options-new">
            {sizeOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
      </div>
      <div className="row">
        <label>
          Quantidade
          <input type="text" inputMode="decimal" autoComplete="off" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label>
          Preço unitário (R$)
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
          />
        </label>
      </div>
      {insight && (
        <p className="muted">
          Última compra: {formatBRL(insight.lastUnitCost)}
          {insight.lastSupplierName ? ` em ${insight.lastSupplierName}` : ''} ({formatDateShort(insight.lastDate)})
          {' · '}Média ({insight.count}x): {formatBRL(insight.avgUnitCost)}
        </p>
      )}
      <button type="button" onClick={addItem}>+ Adicionar item à nota</button>

      {cart.length > 0 && (
        <>
          <h3>Itens desta nota</h3>
          <ul className="list">
            {cart.map((item) => (
              <li key={item.key} className="item">
                <div className="item-head">
                  <strong>
                    {item.productName}
                    {item.brand ? ` · ${item.brand}` : ''}
                    {item.packageSize ? ` · ${item.packageSize}` : ''}
                  </strong>
                </div>
                <p className="muted">
                  {formatQty(item.qty)} × {formatBRL(item.unitCost)} = <strong>{formatBRL(item.qty * item.unitCost)}</strong>
                </p>
                <button type="button" className="danger" onClick={() => removeItem(item.key)}>Remover</button>
              </li>
            ))}
          </ul>
          <p className="total">Total da nota: {formatBRL(cartTotal)}</p>
        </>
      )}

      {problem && <p className="alert">{problem}</p>}
      <button type="button" className="primary" onClick={finish} disabled={cart.length === 0}>
        Finalizar e registrar compra
      </button>
    </div>
  );
}
