import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, SlidersHorizontal, X } from 'lucide-react';
import { VALIDATION, type MovementType, type Product } from '../types';
import { formatCurrencyTHB, formatNumber } from '../lib/format';

interface StockMovementModalProps {
  open: boolean;
  products: Product[];
  initialProductId?: string | null;
  initialType?: MovementType;
  allowAllTypes?: boolean;
  onClose: () => void;
  onSubmit: (params: {
    product: Product;
    type: MovementType;
    quantity: number;
    note: string;
  }) => Promise<void>;
}

export function StockMovementModal({
  open,
  products,
  initialProductId,
  initialType = 'IN',
  allowAllTypes = true,
  onClose,
  onSubmit,
}: StockMovementModalProps) {
  const activeProducts = products.filter((p) => p.isActive);
  const [productId, setProductId] = useState('');
  const [type, setType] = useState<MovementType>(allowAllTypes ? initialType : 'OUT');
  const [amount, setAmount] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setType(allowAllTypes ? initialType : 'OUT');
    const chosen = initialProductId && activeProducts.some((p) => p.id === initialProductId)
      ? initialProductId
      : activeProducts[0]?.id || '';
    setProductId(chosen);
    setAmount('1');
    setNote('');
  }, [open, initialProductId, initialType, allowAllTypes]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const selectedProduct = activeProducts.find((p) => p.id === productId) ?? null;
  const qtyInput = Number(amount);
  const computedNewQty = selectedProduct
    ? type === 'IN'
      ? selectedProduct.quantity + (Number.isFinite(qtyInput) ? qtyInput : 0)
      : type === 'OUT'
        ? selectedProduct.quantity - (Number.isFinite(qtyInput) ? qtyInput : 0)
        : Number.isFinite(qtyInput)
          ? qtyInput
          : selectedProduct.quantity
    : 0;

  const deltaQty = selectedProduct
    ? type === 'ADJUST'
      ? Math.abs(computedNewQty - selectedProduct.quantity)
      : Math.max(0, Number.isFinite(qtyInput) ? qtyInput : 0)
    : 0;

  const txValue = selectedProduct ? deltaQty * selectedProduct.unitCost : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedProduct) {
      setError('กรุณาเลือกสินค้า');
      return;
    }
    if (!Number.isFinite(qtyInput) || (type !== 'ADJUST' ? qtyInput <= 0 : qtyInput < 0)) {
      setError(type === 'ADJUST' ? 'ยอดคงเหลือใหม่ต้องไม่ติดลบ' : 'กรุณาระบุจำนวนมากกว่า 0');
      return;
    }
    if (computedNewQty < 0) {
      setError(`เบิกออกเกินจำนวนคงเหลือ (คงเหลือปัจจุบัน ${formatNumber(selectedProduct.quantity)} ${selectedProduct.unit})`);
      return;
    }
    if (computedNewQty > VALIDATION.MAX_QTY) {
      setError('จำนวนสินค้าเกินขีดจำกัดที่ระบบรองรับ');
      return;
    }

    try {
      setSaving(true);
      await onSubmit({
        product: selectedProduct,
        type: allowAllTypes ? type : 'OUT',
        quantity: qtyInput,
        note: note.trim().slice(0, VALIDATION.NOTE_MAX),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกรายการไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {allowAllTypes ? 'บันทึกความเคลื่อนไหวสต็อก' : 'เบิกออกสินค้า'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          {/* Segmented movement type selector (Admin only sees IN/OUT/ADJUST) */}
          {allowAllTypes && (
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setType('IN')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  type === 'IN' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                รับเข้า
              </button>
              <button
                type="button"
                onClick={() => setType('OUT')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  type === 'OUT' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                เบิกออก
              </button>
              <button
                type="button"
                onClick={() => setType('ADJUST')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  type === 'ADJUST' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                ปรับยอดจริง
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">เลือกสินค้า</label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              required
            >
              {activeProducts.length === 0 ? (
                <option value="">ยังไม่มีสินค้าในระบบ</option>
              ) : (
                activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.sku}] {p.name} (คงเหลือ {formatNumber(p.quantity)} {p.unit})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {type === 'IN'
                ? 'จำนวนที่รับเข้า'
                : type === 'OUT'
                  ? 'จำนวนที่เบิกออก'
                  : 'ยอดคงเหลือจริงที่นับได้'}
              {selectedProduct ? ` (${selectedProduct.unit})` : ''}
            </label>
            <input
              type="number"
              min={type === 'ADJUST' ? '0' : '0.01'}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full px-3 py-2 text-base font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {selectedProduct && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600">คงเหลือเดิม</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {formatNumber(selectedProduct.quantity)} {selectedProduct.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">คงเหลือหลังบันทึก</span>
                <span
                  className={`font-mono tabular-nums font-bold ${
                    computedNewQty <= 0
                      ? 'text-red-600'
                      : computedNewQty <= selectedProduct.minStock
                        ? 'text-amber-600'
                        : 'text-emerald-700'
                  }`}
                >
                  {formatNumber(computedNewQty)} {selectedProduct.unit}
                  {computedNewQty === 0 ? ' (หมดสต็อก!)' : computedNewQty <= selectedProduct.minStock ? ' (ใกล้หมด)' : ''}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-600">มูลค่ารายการโดยประมาณ</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatCurrencyTHB(txValue)}
                </span>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">หมายเหตุ / เลขที่เอกสาร (PO / ใบเบิก)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น รับจาก PO-2026-104 หรือ เบิกใช้แผนกแพ็ค"
              maxLength={VALIDATION.NOTE_MAX}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving || !selectedProduct}
            className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกรายการ'}
          </button>
        </div>
      </form>
    </div>
  );
}
