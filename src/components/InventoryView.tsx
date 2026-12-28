import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { MovementType, Product, UserRole } from '../types';
import {
  downloadCSVFile,
  formatCurrencyTHB,
  formatDateTimeTH,
  formatNumber,
  getStockStatus,
  getStockStatusLabel,
} from '../lib/format';

interface InventoryViewProps {
  products: Product[];
  userRole: UserRole;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onQuickMove: (productId: string, type: MovementType) => void;
}

type StatusFilter = 'all' | 'ok' | 'low' | 'out';

export function InventoryView({
  products,
  userRole,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onQuickMove,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const canManageCatalog = userRole === 'admin';
  const canWithdraw = true;

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (!canManageCatalog && !p.isActive) return false;
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && getStockStatus(p) !== statusFilter) return false;
      if (q) {
        return (
          p.sku.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q) ||
          p.supplier.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, search, categoryFilter, statusFilter, canManageCatalog]);

  const handleExportCSV = () => {
    downloadCSVFile(
      `stockpulse-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      ['SKU', 'ชื่อสินค้า', 'หมวดหมู่', 'หน่วย', 'คงเหลือ', 'จุดสั่งซื้อขั้นต่ำ', 'สถานะ', 'ต้นทุนต่อหน่วย', 'มูลค่ารวม', 'ผู้จัดจำหน่าย', 'ตำแหน่ง', 'อัปเดตล่าสุด'],
      filtered.map((p) => [
        p.sku,
        p.name,
        p.category,
        p.unit,
        p.quantity,
        p.minStock,
        getStockStatusLabel(getStockStatus(p)),
        p.unitCost,
        Number((p.quantity * p.unitCost).toFixed(2)),
        p.supplier,
        p.location,
        formatDateTimeTH(p.updatedAt ?? null),
      ]),
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหา SKU, ชื่อสินค้า, ซัพพลายเออร์..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="กรองตามหมวดหมู่"
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="ALL">ทุกหมวดหมู่</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['ok', 'ปกติ'],
                ['low', 'ใกล้หมด'],
                ['out', 'หมดสต็อก'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {canManageCatalog && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              ส่งออก CSV
            </button>
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มสินค้า
            </button>
          </div>
        )}
      </div>

      {/* High-density data grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">SKU</th>
                <th className="py-3 px-4">ชื่อสินค้า</th>
                <th className="py-3 px-4">หมวดหมู่</th>
                <th className="py-3 px-4 text-right">คงเหลือ</th>
                <th className="py-3 px-4 text-right">ขั้นต่ำ</th>
                {canManageCatalog && <th className="py-3 px-4 text-right">ต้นทุน/หน่วย</th>}
                {canManageCatalog && <th className="py-3 px-4 text-right">มูลค่ารวม</th>}
                <th className="py-3 px-4">สถานะ</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={canManageCatalog ? 9 : 7} className="py-12 px-4 text-center text-sm text-slate-500">
                    ไม่พบรายการสินค้าที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const status = getStockStatus(p);
                  const rowValue = p.quantity * p.unitCost;
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50 transition-colors ${!p.isActive ? 'opacity-60' : ''}`}
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {p.location || '-'} · {p.supplier || 'ไม่ระบุคู่ค้า'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {p.category}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            status === 'out'
                              ? 'text-red-600'
                              : status === 'low'
                                ? 'text-amber-600'
                                : 'text-slate-900'
                          }`}
                        >
                          {formatNumber(p.quantity)}
                        </span>{' '}
                        <span className="text-xs text-slate-500">{p.unit}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 whitespace-nowrap">
                        {formatNumber(p.minStock)}
                      </td>
                      {canManageCatalog && (
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatCurrencyTHB(p.unitCost)}
                        </td>
                      )}
                      {canManageCatalog && (
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-slate-900 whitespace-nowrap">
                          {formatCurrencyTHB(rowValue)}
                        </td>
                      )}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            !p.isActive
                              ? 'text-slate-400'
                              : status === 'out'
                                ? 'text-red-600'
                                : status === 'low'
                                  ? 'text-amber-600'
                                  : 'text-emerald-700'
                          }`}
                        >
                          {!p.isActive ? 'ปิดใช้งาน' : getStockStatusLabel(status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canManageCatalog && p.isActive && (
                            <button
                              type="button"
                              onClick={() => onQuickMove(p.id, 'IN')}
                              title="รับเข้า"
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                            >
                              <ArrowDownLeft className="w-4 h-4" />
                            </button>
                          )}
                          {canWithdraw && p.isActive && p.quantity > 0 && (
                            <button
                              type="button"
                              onClick={() => onQuickMove(p.id, 'OUT')}
                              title="เบิกออก"
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              {!canManageCatalog && <span>เบิกออก</span>}
                            </button>
                          )}
                          {canManageCatalog && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditProduct(p)}
                                title="แก้ไขสินค้า"
                                className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteProduct(p)}
                                title="ลบสินค้า"
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>แสดง {formatNumber(filtered.length)} จากทั้งหมด {formatNumber(products.length)} รายการ</span>
          {canManageCatalog && (
            <span className="font-mono tabular-nums">
              มูลค่ารวมที่กรอง: {formatCurrencyTHB(filtered.reduce((s, p) => s + p.quantity * p.unitCost, 0))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
