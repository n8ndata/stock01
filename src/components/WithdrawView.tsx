import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Package,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { VALIDATION, type MovementType, type Product, type StockMovement } from '../types';
import {
  formatDateTimeTH,
  formatNumber,
  getMovementTypeLabel,
  getStockStatus,
  getStockStatusLabel,
} from '../lib/format';

interface WithdrawViewProps {
  products: Product[];
  movements: StockMovement[];
  currentUserId: string;
  currentUserName: string;
  isAdmin: boolean;
  onSubmitMovement: (params: {
    product: Product;
    type: MovementType;
    quantity: number;
    note: string;
  }) => Promise<void>;
}

export function WithdrawView({
  products,
  movements,
  currentUserId,
  currentUserName,
  isAdmin,
  onSubmitMovement,
}: WithdrawViewProps) {
  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [mode, setMode] = useState<MovementType>(isAdmin ? 'IN' : 'OUT');
  const [quantity, setQuantity] = useState('1');
  const [requesterDept, setRequesterDept] = useState('');
  const [note, setNote] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | MovementType>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveMode: MovementType = isAdmin ? mode : 'OUT';

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
      );
    });
  }, [activeProducts, search]);

  const selectedProduct = activeProducts.find((p) => p.id === selectedId) ?? filteredProducts[0] ?? null;
  const qtyNum = Number(quantity);
  const safeQty = Number.isFinite(qtyNum) ? qtyNum : 0;

  const remainingAfter = selectedProduct
    ? effectiveMode === 'IN'
      ? selectedProduct.quantity + safeQty
      : effectiveMode === 'OUT'
        ? selectedProduct.quantity - safeQty
        : safeQty
    : 0;

  const recentMovements = useMemo(() => {
    const base = isAdmin
      ? movements
      : movements.filter((m) => m.type === 'OUT' && m.recordedByUid === currentUserId);
    if (!isAdmin || historyFilter === 'ALL') {
      return base.slice(0, 20);
    }
    return base.filter((m) => m.type === historyFilter).slice(0, 20);
  }, [movements, currentUserId, isAdmin, historyFilter]);

  const handleQuickAdd = (delta: number) => {
    const next = Math.max(0, (Number.isFinite(Number(quantity)) ? Number(quantity) : 0) + delta);
    setQuantity(String(next));
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedProduct) {
      setError('กรุณาเลือกสินค้า');
      return;
    }
    if (effectiveMode === 'OUT' && selectedProduct.quantity <= 0) {
      setError('สินค้านี้หมดสต็อกแล้ว ไม่สามารถเบิกออกได้');
      return;
    }
    if (!Number.isFinite(qtyNum) || (effectiveMode !== 'ADJUST' ? qtyNum <= 0 : qtyNum < 0)) {
      setError(effectiveMode === 'ADJUST' ? 'ยอดคงเหลือใหม่ต้องไม่ติดลบ' : 'กรุณาระบุจำนวนมากกว่า 0');
      return;
    }
    if (effectiveMode === 'OUT' && qtyNum > selectedProduct.quantity) {
      setError(`จำนวนที่เบิกเกินยอดคงเหลือ (คงเหลือ ${formatNumber(selectedProduct.quantity)} ${selectedProduct.unit})`);
      return;
    }
    if (remainingAfter > VALIDATION.MAX_QTY) {
      setError('จำนวนสินค้าเกินขีดจำกัดที่ระบบรองรับ');
      return;
    }

    const prefixLabel = effectiveMode === 'IN' ? 'ผู้ส่ง/เอกสาร' : effectiveMode === 'OUT' ? 'แผนก/ผู้ขอเบิก' : 'สาเหตุการปรับยอด';
    const combinedNote = [
      requesterDept.trim() ? `${prefixLabel}: ${requesterDept.trim()}` : '',
      note.trim(),
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, VALIDATION.NOTE_MAX);

    try {
      setSubmitting(true);
      await onSubmitMovement({
        product: selectedProduct,
        type: effectiveMode,
        quantity: qtyNum,
        note: combinedNote,
      });
      setQuantity(effectiveMode === 'ADJUST' ? String(qtyNum) : '1');
      setNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกรายการไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Product Picker with Live Balances */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isAdmin ? 'เลือกสินค้าเพื่อรับเข้า / เบิกออก / ปรับยอด' : 'เลือกสินค้าที่ต้องการเบิกออก'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">แสดงยอดคงเหลือปัจจุบันแบบเรียลไทม์</p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหา SKU, ชื่อสินค้า..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
              />
            </div>
          </div>

          {filteredProducts.length === 0 ? (
            <div className="p-10 text-center">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm text-slate-500">ไม่พบรายการสินค้าที่ตรงกับคำค้นหา</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {filteredProducts.map((p) => {
                const status = getStockStatus(p);
                const isSelected = selectedProduct?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(p.id);
                      if (effectiveMode === 'ADJUST') {
                        setQuantity(String(p.quantity));
                      }
                      setError(null);
                    }}
                    className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{p.sku}</span>
                        <span
                          className={`text-xs font-semibold ${
                            status === 'out'
                              ? 'text-red-600'
                              : status === 'low'
                                ? 'text-amber-600'
                                : 'text-emerald-700'
                          }`}
                        >
                          {getStockStatusLabel(status)}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 truncate mt-0.5">{p.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {p.category} · ตำแหน่ง {p.location || '-'}
                      </div>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div
                        className={`text-base font-bold ${
                          status === 'out'
                            ? 'text-red-600'
                            : status === 'low'
                              ? 'text-amber-600'
                              : 'text-slate-900'
                        }`}
                      >
                        {formatNumber(p.quantity)}
                      </div>
                      <div className="text-[11px] text-slate-500">{p.unit}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Fast Stock-In / Stock-Out / Adjust Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 lg:sticky lg:top-20"
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                effectiveMode === 'IN'
                  ? 'bg-emerald-50 text-emerald-700'
                  : effectiveMode === 'OUT'
                    ? 'bg-red-50 text-red-600'
                    : 'bg-slate-100 text-slate-800'
              }`}
            >
              {effectiveMode === 'IN' ? (
                <ArrowDownLeft className="w-4 h-4" />
              ) : effectiveMode === 'OUT' ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <SlidersHorizontal className="w-4 h-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {effectiveMode === 'IN'
                  ? 'แบบฟอร์มรับเข้าสินค้า'
                  : effectiveMode === 'OUT'
                    ? 'แบบฟอร์มเบิกออกสินค้า'
                    : 'แบบฟอร์มปรับยอดคงเหลือจริง'}
              </h2>
              <p className="text-xs text-slate-500">ผู้บันทึก: {currentUserName}</p>
            </div>
          </div>

          {/* Mode Toggle — Strictly Admin sees IN / OUT / ADJUST */}
          {isAdmin && (
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('IN');
                  setQuantity('1');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'IN' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                รับเข้า
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('OUT');
                  setQuantity('1');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'OUT' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                เบิกออก
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('ADJUST');
                  if (selectedProduct) setQuantity(String(selectedProduct.quantity));
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'ADJUST' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                ปรับยอด
              </button>
            </div>
          )}

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          {selectedProduct ? (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
              <div className="font-mono text-slate-500">{selectedProduct.sku}</div>
              <div className="text-sm font-semibold text-slate-900">{selectedProduct.name}</div>
              <div className="text-slate-600 pt-1">
                คงเหลือปัจจุบัน:{' '}
                <span className="font-mono font-bold text-slate-900">
                  {formatNumber(selectedProduct.quantity)} {selectedProduct.unit}
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-500">
              ยังไม่มีสินค้าในระบบให้ทำรายการ
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {effectiveMode === 'IN'
                ? 'จำนวนที่รับเข้า'
                : effectiveMode === 'OUT'
                  ? 'จำนวนที่ต้องการเบิกออก'
                  : 'ยอดคงเหลือจริงที่นับได้'}
              {selectedProduct ? ` (${selectedProduct.unit})` : ''}
            </label>
            <input
              type="number"
              min={effectiveMode === 'ADJUST' ? '0' : '0.01'}
              max={effectiveMode === 'OUT' && selectedProduct ? Math.max(0.01, selectedProduct.quantity) : undefined}
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              disabled={!selectedProduct || (effectiveMode === 'OUT' && selectedProduct.quantity <= 0)}
              required
              className="w-full px-3.5 py-2.5 text-base font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600 disabled:bg-slate-100"
            />
            {selectedProduct && effectiveMode !== 'ADJUST' && (
              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                {[1, 5, 10, 50].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => handleQuickAdd(d)}
                    className="px-2.5 py-1 text-xs font-mono font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                  >
                    +{d}
                  </button>
                ))}
              </div>
            )}
            {selectedProduct && (
              <p className="mt-2 text-xs text-slate-600 tabular-nums">
                ยอดคงเหลือหลังบันทึก:{' '}
                <span
                  className={`font-mono font-bold ${
                    remainingAfter < 0
                      ? 'text-red-600'
                      : remainingAfter === 0
                        ? 'text-red-600'
                        : remainingAfter <= selectedProduct.minStock
                          ? 'text-amber-600'
                          : 'text-emerald-700'
                  }`}
                >
                  {formatNumber(remainingAfter)} {selectedProduct.unit}
                </span>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {effectiveMode === 'IN'
                ? 'เลขที่ใบสั่งซื้อ (PO) / ผู้จัดส่ง'
                : effectiveMode === 'OUT'
                  ? 'แผนก / งานที่นำไปใช้ (ไม่บังคับ)'
                  : 'สาเหตุการปรับยอด'}
            </label>
            <input
              type="text"
              value={requesterDept}
              onChange={(e) => setRequesterDept(e.target.value)}
              placeholder={
                effectiveMode === 'IN'
                  ? 'เช่น PO-2026-108 · ไทยแพ็คเกจจิ้ง'
                  : effectiveMode === 'OUT'
                    ? 'เช่น ฝ่ายแพ็คสินค้า, ช่างซ่อมบำรุง'
                    : 'เช่น ตรวจนับสต็อกประจำเดือน'
              }
              maxLength={80}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              หมายเหตุเพิ่มเติม (ไม่บังคับ)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="รายละเอียดเพิ่มเติม..."
              maxLength={180}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={
              submitting ||
              !selectedProduct ||
              (effectiveMode === 'OUT' && selectedProduct.quantity <= 0)
            }
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
              effectiveMode === 'IN'
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : effectiveMode === 'OUT'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-slate-900 hover:bg-slate-800'
            }`}
          >
            {effectiveMode === 'IN' ? (
              <ArrowDownLeft className="w-4 h-4" />
            ) : effectiveMode === 'OUT' ? (
              <ArrowUpRight className="w-4 h-4" />
            ) : (
              <SlidersHorizontal className="w-4 h-4" />
            )}
            {submitting
              ? 'กำลังบันทึก...'
              : effectiveMode === 'IN'
                ? 'ยืนยันรับเข้าสินค้า'
                : effectiveMode === 'OUT'
                  ? 'ยืนยันเบิกออกสินค้า'
                  : 'ยืนยันปรับยอดคงเหลือ'}
          </button>
        </form>
      </div>

      {/* History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              {isAdmin ? 'ประวัติรับเข้า / เบิกออก / ปรับยอดล่าสุด' : 'ประวัติการเบิกออกล่าสุดของคุณ'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAdmin ? 'แสดงความเคลื่อนไหวล่าสุดจากผู้ใช้ทุกคนในระบบ' : 'รายการที่คุณเบิกออก 20 รายการล่าสุด'}
            </p>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
              {(
                [
                  ['ALL', 'ทั้งหมด'],
                  ['IN', 'รับเข้า'],
                  ['OUT', 'เบิกออก'],
                  ['ADJUST', 'ปรับยอด'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHistoryFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    historyFilter === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                <th className="py-2.5 px-4">วันเวลา</th>
                {isAdmin && <th className="py-2.5 px-4">ประเภท</th>}
                <th className="py-2.5 px-4">SKU / สินค้า</th>
                <th className="py-2.5 px-4 text-right">จำนวน</th>
                <th className="py-2.5 px-4 text-right">คงเหลือใหม่</th>
                {isAdmin && <th className="py-2.5 px-4">ผู้ดำเนินการ</th>}
                <th className="py-2.5 px-4">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentMovements.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 7 : 5} className="py-8 text-center text-slate-500">
                    ยังไม่มีรายการบันทึก
                  </td>
                </tr>
              ) : (
                recentMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTimeTH(m.createdAt ?? null)}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                        <span
                          className={
                            m.type === 'IN'
                              ? 'text-emerald-700'
                              : m.type === 'OUT'
                                ? 'text-red-600'
                                : 'text-slate-700'
                          }
                        >
                          {getMovementTypeLabel(m.type)}
                        </span>
                      </td>
                    )}
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-slate-900">{m.productName}</span>
                      <span className="ml-1.5 font-mono text-slate-400">{m.sku}</span>
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                        m.type === 'IN'
                          ? 'text-emerald-700'
                          : m.type === 'OUT'
                            ? 'text-red-600'
                            : 'text-slate-700'
                      }`}
                    >
                      {m.type === 'IN' ? '+' : m.type === 'OUT' ? '-' : ''}{formatNumber(m.quantity)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(m.newQty)}
                    </td>
                    {isAdmin && (
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                        {m.recordedByName}
                      </td>
                    )}
                    <td className="py-2.5 px-4 text-slate-600 max-w-[260px] truncate">
                      {m.note || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
