import { describe, it, expect } from 'vitest';
import { productFromRow, productToRow, purchaseChanges, purchaseFromRow, usageFromRow } from './remote.js';

describe('conversão nuvem <-> app', () => {
  it('produto da nuvem vira produto do app, com números de verdade', () => {
    const p = productFromRow(
      {
        id: 7,
        name: 'Thinner',
        min_qty: '2.5',
        current_qty: 3,
        preferred_brand: 'Itaqua',
        package_size: '5 litros',
        kind: 'insumo',
        color: '',
        code: '',
        purchase_type: '',
        created_at: '2026-12-15T10:00:00Z',
      },
      'FOTO',
    );
    expect(p).toMatchObject({ id: 7, name: 'Thinner', minQty: 2.5, currentQty: 3, preferredBrand: 'Itaqua', packageSize: '5 litros', photo: 'FOTO' });
  });

  it('só manda para a nuvem os campos informados', () => {
    expect(productToRow({ name: 'Lixa', minQty: 5, photo: 'X' })).toEqual({ name: 'Lixa', min_qty: 5 });
    expect(productToRow({ currentQty: 0 })).toEqual({ current_qty: 0 });
  });

  it('compra e baixa da nuvem viram objetos do app', () => {
    expect(
      purchaseFromRow({ id: 1, product_id: 2, product_name: 'Lixa', brand: '', package_size: '18x40', supplier_id: null, supplier_name: null, note_number: '', receipt_id: 'r1', qty: '1.5', unit_cost: '3.9', total: '5.85', date: '2026-12-15' }),
    ).toEqual({ id: 1, productId: 2, productName: 'Lixa', brand: '', packageSize: '18x40', supplierId: null, supplierName: null, noteNumber: '', receiptId: 'r1', qty: 1.5, unitCost: 3.9, total: 5.85, date: '2026-12-15' });
    expect(usageFromRow({ id: 3, product_id: 2, product_name: 'Lixa', qty: 1, date: '2026-12-15', created_at: '2026-12-15T10:00:00Z' })).toMatchObject({ productId: 2, qty: 1 });
  });

  it('editar compra mantém fornecedor vazio (para poder tirar o fornecedor)', () => {
    expect(purchaseChanges({ id: 9, qty: 2, supplierId: null, supplierName: null, photo: 'X', receiptId: 'r' })).toEqual({
      qty: 2,
      supplierId: null,
      supplierName: null,
    });
  });
});
