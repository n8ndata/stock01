import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Mail,
  Package,
  Plus,
} from 'lucide-react';
import type { MovementType, Product, StockMovement, UserRole } from '../types';
import {
  formatCompactNumber,
  formatCurrencyTHB,
  formatDateTimeTH,
  formatNumber,
  getMovementTypeLabel,
  getStockStatus,
  getStockStatusLabel,
} from '../lib/format';

interface DashboardViewProps {
  products: Product[];
  movements: StockMovement[];
  loading: boolean;
  userRole: UserRole;
  onAddProduct: () => void;
  onQuickMove: (productId: string, type: MovementType) => void;
  onSendStockAlertEmail: (mode: 'out' | 'all_attention') => void;
  onSeedStarterData: () => void;
  seeding: boolean;
}

export function DashboardView({
  products,
  movements,
  loading,
  userRole,
  onAddProduct,
  onQuickMove,
  onSendStockAlertEmail,
  onSeedStarterData,
  seeding,
}: DashboardViewProps) {
  const canManageCatalog = userRole === 'admin';
  const canWithdraw = true;

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const metrics = useMemo(() => {
    let totalValue = 0;
    let totalUnits = 0;
    const outItems: Product[] = [];
    const lowItems: Product[] = [];

    for (const p of activeProducts) {
      totalValue += p.quantity * p.unitCost;
      totalUnits += p.quantity;
      const status = getStockStatus(p);
      if (status === 'out') outItems.push(p);
      else if (status === 'low') lowItems.push(p);
    }

    const inStockRate = activeProducts.length > 0
      ? ((activeProducts.length - outItems.length) / activeProducts.length) * 100
      : 100;

    return {
      totalValue,
      totalUnits,
      skuCount: activeProducts.length,
      outItems,
      lowItems,
      inStockRate,
    };
  }, [activeProducts]);

  // Real 7-day movement trend from Firestore movements
  const movementTrendData = useMemo(() => {
    const days: { key: string; label: string; inbound: number; outbound: number; inboundQty: number; outboundQty: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short' }).format(d);
      days.push({ key, label, inbound: 0, outbound: 0, inboundQty: 0, outboundQty: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));

    for (const m of movements) {
      const dt = m.createdAt?.toDate ? m.createdAt.toDate() : null;
      if (!dt) continue;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const bucket = dayMap.get(key);
      if (!bucket) continue;
      if (m.type === 'IN') {
        bucket.inbound += m.totalValue;
        bucket.inboundQty += m.quantity;
      }
      if (m.type === 'OUT') {
        bucket.outbound += m.totalValue;
        bucket.outboundQty += m.quantity;
      }
    }

    return days;
  }, [movements]);

  // Real category valuation breakdown
  const categoryData = useMemo(() => {
    const map = new Map<string, { category: string; value: number; units: number; skus: number }>();
    for (const p of activeProducts) {
      const current = map.get(p.category) ?? { category: p.category, value: 0, units: 0, skus: 0 };
      current.value += p.quantity * p.unitCost;
      current.units += p.quantity;
      current.skus += 1;
      map.set(p.category, current);
    }
    return Array.from(map.values())
      .sort((a, b) => (canManageCatalog ? b.value - a.value : b.units - a.units))
      .slice(0, 6);
  }, [activeProducts, canManageCatalog]);

  const attentionItems = useMemo(
    () => [...metrics.outItems, ...metrics.lowItems].slice(0, 8),
    [metrics.outItems, metrics.lowItems],
  );

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 bg-white border border-slate-200 rounded-xl" />
          <div className="lg:col-span-5 h-80 bg-white border border-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  // Real empty state when no products exist yet
  if (activeProducts.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
          <Package className="w-6 h-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">ยังไม่มีข้อมูลสินค้าในคลัง</h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          เริ่มต้นเพิ่มรายการสินค้าแรกของคุณเพื่อติดตามยอดคงเหลือ กราฟมูลค่าสต็อก และเปิดระบบแจ้งเตือนสินค้าใกล้หมดแบบเรียลไทม์
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {canManageCatalog && (
            <button
              type="button"
              onClick={onAddProduct}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              เพิ่มสินค้าแรก
            </button>
          )}
          {canManageCatalog && (
            <button
              type="button"
              onClick={onSeedStarterData}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              {seeding ? 'กำลังเพิ่มรายการ...' : 'โหลดชุดสินค้าเริ่มต้น (8 รายการ)'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Real-time alert callout strip only when there are stockouts or low stock */}
      {(metrics.outItems.length > 0 || metrics.lowItems.length > 0) && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                metrics.outItems.length > 0 ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
              }`}
            >
              {metrics.outItems.length > 0 ? (
                <AlertOctagon className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {metrics.outItems.length > 0
                  ? `พบสินค้าหมดสต็อก ${metrics.outItems.length} รายการ และใกล้หมด ${metrics.lowItems.length} รายการ`
                  : `พบสินค้าใกล้ถึงจุดสั่งซื้อขั้นต่ำ ${metrics.lowItems.length} รายการ`}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {canManageCatalog
                  ? 'กดส่งอีเมลแจ้งเตือนผ่าน Gmail เพื่อให้ฝ่ายจัดซื้อและผู้บริหารดำเนินการเติมสต็อกทันที'
                  : 'แจ้งให้ผู้ดูแลระบบทราบเพื่อดำเนินการสั่งเติมสต็อกเพิ่มเติม'}
              </p>
            </div>
          </div>
          {canManageCatalog && (
            <div className="flex items-center gap-2 shrink-0">
              {metrics.outItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSendStockAlertEmail('out')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  แจ้งเตือนหมดสต็อกทาง Gmail
                </button>
              )}
              <button
                type="button"
                onClick={() => onSendStockAlertEmail('all_attention')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                ส่งสรุปรายการเฝ้าระวัง
              </button>
            </div>
          )}
        </div>
      )}

      {/* 4 Crisp KPI Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {canManageCatalog ? 'มูลค่าสต็อกคงเหลือรวม' : 'จำนวนสินค้าคงเหลือรวม'}
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {canManageCatalog ? formatCurrencyTHB(metrics.totalValue) : formatNumber(metrics.totalUnits)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {canManageCatalog ? `รวมทั้งหมด ${formatNumber(metrics.totalUnits)} หน่วย` : 'หน่วยรวมทุกหมวดหมู่'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">รายการสินค้าที่ใช้งาน</p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums tracking-tight">
            {formatNumber(metrics.skuCount)} <span className="text-sm font-normal text-slate-500">SKU</span>
          </p>
          <p className="mt-1.5 text-xs text-emerald-700 font-medium tabular-nums">
            พร้อมใช้งาน {metrics.inStockRate.toFixed(1)}%
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">สินค้าใกล้หมด (ต้องสั่งเพิ่ม)</p>
          <p className={`mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight ${metrics.lowItems.length > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
            {formatNumber(metrics.lowItems.length)} <span className="text-sm font-normal text-slate-500">รายการ</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">ต่ำกว่าหรือเท่าจุดสั่งซื้อ</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">สินค้าหมดสต็อก</p>
          <p className={`mt-2 font-mono text-2xl font-bold tabular-nums tracking-tight ${metrics.outItems.length > 0 ? 'text-red-600' : 'text-slate-900'}`}>
            {formatNumber(metrics.outItems.length)} <span className="text-sm font-normal text-slate-500">รายการ</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">ต้องเร่งจัดซื้อด่วน</p>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {canManageCatalog ? 'มูลค่ารับเข้า vs เบิกออก (7 วันล่าสุด)' : 'จำนวนเบิกออกของคุณ (7 วันล่าสุด)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">คำนวณเรียลไทม์จากประวัติการเคลื่อนไหวสต็อก</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 shrink-0">
              {canManageCatalog && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-teal-600 inline-block" />
                  รับเข้า
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-800 inline-block" />
                เบิกออก
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={movementTrendData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="inFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="outFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1e293b" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#1e293b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v: number) => formatCompactNumber(v)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value ?? 0);
                    if (canManageCatalog) {
                      return [formatCurrencyTHB(num), name === 'inbound' ? 'รับเข้า' : 'เบิกออก'];
                    }
                    return [`${formatNumber(num)} หน่วย`, 'เบิกออก'];
                  }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                  }}
                />
                {canManageCatalog && (
                  <Area type="monotone" dataKey="inbound" stroke="#0d9488" strokeWidth={2} fill="url(#inFill)" />
                )}
                <Area
                  type="monotone"
                  dataKey={canManageCatalog ? 'outbound' : 'outboundQty'}
                  stroke="#1e293b"
                  strokeWidth={2}
                  fill="url(#outFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-5">
            <h2 className="text-sm font-bold text-slate-900">
              {canManageCatalog ? 'มูลค่าสต็อกแยกตามหมวดหมู่' : 'ยอดคงเหลือแยกตามหมวดหมู่'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canManageCatalog ? '6 หมวดหมู่ที่มีมูลค่าคงคลังสูงสุด (บาท)' : '6 หมวดหมู่ที่มีจำนวนคงเหลือสูงสุด (หน่วย)'}
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v: number) => formatCompactNumber(v)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="category"
                  width={108}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => {
                    const num = Number(value ?? 0);
                    return canManageCatalog
                      ? [formatCurrencyTHB(num), 'มูลค่าคงเหลือ']
                      : [`${formatNumber(num)} หน่วย`, 'ยอดคงเหลือ'];
                  }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey={canManageCatalog ? 'value' : 'units'} fill="#0f172a" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom row: Low/Out Attention Table + Recent Movements */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">รายการสินค้าต้องเฝ้าระวัง</h2>
              <p className="text-xs text-slate-500 mt-0.5">สินค้าที่คงเหลือเท่ากับหรือต่ำกว่าจุดสั่งซื้อขั้นต่ำ</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {attentionItems.length} รายการ
            </span>
          </div>
          {attentionItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              สินค้าทุกรายการอยู่ในเกณฑ์ปกติ ไม่มีรายการใกล้หมดหรือหมดสต็อก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">SKU / สินค้า</th>
                    <th className="py-2.5 px-4 text-right">คงเหลือ / ขั้นต่ำ</th>
                    <th className="py-2.5 px-4">สถานะ</th>
                    {canWithdraw && <th className="py-2.5 px-4 text-right">จัดการด่วน</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attentionItems.map((p) => {
                    const status = getStockStatus(p);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900 truncate max-w-[260px]">{p.name}</div>
                          <div className="text-xs font-mono text-slate-500">{p.sku} · {p.category}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className={status === 'out' ? 'font-bold text-red-600' : 'font-semibold text-amber-600'}>
                            {formatNumber(p.quantity)}
                          </span>
                          <span className="text-slate-400"> / {formatNumber(p.minStock)} {p.unit}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${status === 'out' ? 'text-red-600' : 'text-amber-600'}`}>
                            {getStockStatusLabel(status)}
                          </span>
                        </td>
                        {canWithdraw && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {canManageCatalog ? (
                              <button
                                type="button"
                                onClick={() => onQuickMove(p.id, 'IN')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded-md transition-colors cursor-pointer"
                              >
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                                รับเข้า
                              </button>
                            ) : p.quantity > 0 ? (
                              <button
                                type="button"
                                onClick={() => onQuickMove(p.id, 'OUT')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              >
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                เบิกออก
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">หมดแล้ว</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">ความเคลื่อนไหวล่าสุด</h2>
            <p className="text-xs text-slate-500 mt-0.5">อัปเดตสดทันทีที่มีการบันทึก</p>
          </div>
          {movements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              ยังไม่มีรายการรับเข้าหรือเบิกออก
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {movements.slice(0, 6).map((m) => (
                <li key={m.id} className="px-6 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                      {m.type === 'IN' ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : m.type === 'OUT' ? (
                        <ArrowUpRight className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      ) : null}
                      <span className="truncate">{m.productName}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {getMovementTypeLabel(m.type)} · {m.recordedByName} · {formatDateTimeTH(m.createdAt ?? null)}
                    </div>
                  </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <div
                        className={`text-xs font-semibold ${
                          m.type === 'IN' ? 'text-emerald-700' : m.type === 'OUT' ? 'text-red-600' : 'text-slate-700'
                        }`}
                      >
                        {m.type === 'IN' ? '+' : m.type === 'OUT' ? '-' : ''}{formatNumber(m.quantity)}
                      </div>
                      {canManageCatalog && (
                        <div className="text-[11px] text-slate-500">{formatCurrencyTHB(m.totalValue)}</div>
                      )}
                    </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
