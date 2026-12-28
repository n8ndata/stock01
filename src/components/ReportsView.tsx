import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  ExternalLink,
  Mail,
  Printer,
  RefreshCw,
  Sheet,
} from 'lucide-react';
import type { AppSettings, Product, StockMovement, UserRole } from '../types';
import {
  downloadCSVFile,
  formatCompactNumber,
  formatCurrencyTHB,
  formatDateTimeTH,
  formatNumber,
  getMovementTypeLabel,
  getStockStatus,
} from '../lib/format';

interface ReportsViewProps {
  products: Product[];
  movements: StockMovement[];
  settings: AppSettings;
  userRole: UserRole;
  hasWorkspaceToken: boolean;
  onReconnectGoogle: () => void;
  onSendDailySummaryEmail: (kpiSnapshot: { monthSpend: number }) => void;
  onSyncGoogleSheet: (mode: 'existing' | 'new', sheetIdInput: string, kpiRows: (string | number)[][]) => void;
}

export function ReportsView({
  products,
  movements,
  settings,
  userRole,
  hasWorkspaceToken,
  onReconnectGoogle,
  onSendDailySummaryEmail,
  onSyncGoogleSheet,
}: ReportsViewProps) {
  const [sheetIdInput, setSheetIdInput] = useState(settings.spreadsheetId || '');
  const canManageIntegrations = userRole === 'admin' || userRole === 'manager';

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const kpi = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const totalInventoryValue = activeProducts.reduce((s, p) => s + p.quantity * p.unitCost, 0);
    const outCount = activeProducts.filter((p) => getStockStatus(p) === 'out').length;
    const lowCount = activeProducts.filter((p) => getStockStatus(p) === 'low').length;
    const inStockRate = activeProducts.length > 0
      ? ((activeProducts.length - outCount) / activeProducts.length) * 100
      : 100;

    let monthInSpend = 0;
    let monthOutCost = 0;
    let allInSpend = 0;
    let allOutCost = 0;

    const categoryExpenseMap = new Map<
      string,
      { category: string; stockValue: number; purchaseSpend: number; consumptionCost: number }
    >();

    for (const p of activeProducts) {
      const entry = categoryExpenseMap.get(p.category) ?? {
        category: p.category,
        stockValue: 0,
        purchaseSpend: 0,
        consumptionCost: 0,
      };
      entry.stockValue += p.quantity * p.unitCost;
      categoryExpenseMap.set(p.category, entry);
    }

    for (const m of movements) {
      const dt = m.createdAt?.toDate ? m.createdAt.toDate() : null;
      const inCurrentMonth = dt ? dt >= monthStart : false;
      if (m.type === 'IN') {
        allInSpend += m.totalValue;
        if (inCurrentMonth) monthInSpend += m.totalValue;
      } else if (m.type === 'OUT') {
        allOutCost += m.totalValue;
        if (inCurrentMonth) monthOutCost += m.totalValue;
      }

      const entry = categoryExpenseMap.get(m.category) ?? {
        category: m.category,
        stockValue: 0,
        purchaseSpend: 0,
        consumptionCost: 0,
      };
      if (m.type === 'IN') entry.purchaseSpend += m.totalValue;
      if (m.type === 'OUT') entry.consumptionCost += m.totalValue;
      categoryExpenseMap.set(m.category, entry);
    }

    const turnover = totalInventoryValue > 0 ? allOutCost / totalInventoryValue : 0;
    const budgetUtilPct = settings.monthlyBudget > 0 ? (monthInSpend / settings.monthlyBudget) * 100 : 0;
    const estimatedReorderCost = activeProducts
      .filter((p) => getStockStatus(p) !== 'ok')
      .reduce((s, p) => {
        const deficit = Math.max(0, p.minStock * 2 - p.quantity);
        return s + deficit * p.unitCost;
      }, 0);

    const topCostProducts = [...activeProducts]
      .map((p) => ({
        ...p,
        totalValue: p.quantity * p.unitCost,
      }))
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 8);

    const categoryBreakdown = Array.from(categoryExpenseMap.values()).sort(
      (a, b) => b.stockValue - a.stockValue,
    );

    return {
      totalInventoryValue,
      outCount,
      lowCount,
      inStockRate,
      monthInSpend,
      monthOutCost,
      allInSpend,
      allOutCost,
      turnover,
      budgetUtilPct,
      estimatedReorderCost,
      topCostProducts,
      categoryBreakdown,
    };
  }, [activeProducts, movements, settings.monthlyBudget]);

  const kpiRowsForSheets = useMemo<(string | number)[][]>(() => {
    return [
      ['ตัวชี้วัด KPI ผู้บริหาร (StockPulse)', 'ค่า', 'หน่วย / หมายเหตุ'],
      ['บริษัท / คลังสินค้า', settings.companyName, formatDateTimeTH(new Date())],
      ['มูลค่าสต็อกคงเหลือรวม', Number(kpi.totalInventoryValue.toFixed(2)), 'บาท'],
      ['จำนวนรายการทั้งหมด', activeProducts.length, 'SKU'],
      ['อัตราความพร้อมของสต็อก (In-Stock Rate)', `${kpi.inStockRate.toFixed(1)}%`, 'เป้าหมาย >= 95%'],
      ['รายการหมดสต็อก', kpi.outCount, 'รายการ'],
      ['รายการใกล้หมด', kpi.lowCount, 'รายการ'],
      ['ต้นทุนซื้อเข้าเดือนนี้', Number(kpi.monthInSpend.toFixed(2)), 'บาท'],
      ['มูลค่าเบิกใช้เดือนนี้', Number(kpi.monthOutCost.toFixed(2)), 'บาท'],
      ['งบประมาณรายเดือน', settings.monthlyBudget, 'บาท'],
      ['สัดส่วนใช้งบประมาณ', `${kpi.budgetUtilPct.toFixed(1)}%`, 'เทียบกับงบที่ตั้งไว้'],
      ['อัตราหมุนเวียนสต็อก (Turnover Ratio)', Number(kpi.turnover.toFixed(2)), 'เท่า'],
      ['ประมาณการงบสั่งซื้อเติมสต็อก', Number(kpi.estimatedReorderCost.toFixed(2)), 'บาท (เติมเป็น 2 เท่าของจุดขั้นต่ำ)'],
      [],
      ['หมวดหมู่', 'มูลค่าคงเหลือ (บาท)', 'ต้นทุนรับเข้าสะสม (บาท)', 'มูลค่าเบิกใช้สะสม (บาท)'],
      ...kpi.categoryBreakdown.map((c) => [
        c.category,
        Number(c.stockValue.toFixed(2)),
        Number(c.purchaseSpend.toFixed(2)),
        Number(c.consumptionCost.toFixed(2)),
      ]),
    ];
  }, [kpi, settings.companyName, settings.monthlyBudget, activeProducts.length]);

  const handleExportKpiCSV = () => {
    downloadCSVFile(
      `stockpulse-kpi-executive-${new Date().toISOString().slice(0, 10)}.csv`,
      ['หัวข้อ', 'ค่า / มูลค่าคงเหลือ', 'หมายเหตุ / ต้นทุนรับเข้า', 'มูลค่าเบิกใช้'],
      kpiRowsForSheets.map((r) => [r[0] ?? '', r[1] ?? '', r[2] ?? '', r[3] ?? '']),
    );
  };

  return (
    <div className="space-y-6">
      {/* Executive Actions Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-base font-bold text-slate-900">รายงาน KPI วิเคราะห์ค่าใช้จ่ายสำหรับผู้บริหาร</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            สรุปต้นทุนซื้อเข้า มูลค่าเบิกใช้ อัตราการหมุนเวียน และงบประมาณสั่งซื้อเติมสต็อก
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            พิมพ์รายงาน / PDF
          </button>
          <button
            type="button"
            onClick={handleExportKpiCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            ดาวน์โหลด CSV
          </button>
          <button
            type="button"
            onClick={() => onSendDailySummaryEmail({ monthSpend: kpi.monthInSpend })}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            ส่งรายงานประจำวันทาง Gmail
          </button>
        </div>
      </div>

      {/* Print-only title */}
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold text-slate-900">{settings.companyName} — รายงาน KPI สรุปผู้บริหาร</h1>
        <p className="text-xs text-slate-600">พิมพ์เมื่อ {formatDateTimeTH(new Date())}</p>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 print-card">
          <p className="text-xs font-medium text-slate-500">ต้นทุนซื้อเข้าเดือนนี้</p>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatCurrencyTHB(kpi.monthInSpend)}
          </p>
          <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${kpi.budgetUtilPct > 90 ? 'bg-red-500' : 'bg-teal-600'}`}
              style={{ width: `${Math.min(100, kpi.budgetUtilPct)}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
            {kpi.budgetUtilPct.toFixed(1)}% ของงบ {formatCurrencyTHB(settings.monthlyBudget)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 print-card">
          <p className="text-xs font-medium text-slate-500">มูลค่าเบิกใช้เดือนนี้</p>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {formatCurrencyTHB(kpi.monthOutCost)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            สะสมทั้งหมด {formatCurrencyTHB(kpi.allOutCost)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 print-card">
          <p className="text-xs font-medium text-slate-500">อัตราความพร้อม / หมุนเวียน</p>
          <p className="mt-2 font-mono text-xl font-bold text-slate-900 tabular-nums">
            {kpi.inStockRate.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Turnover Ratio: {kpi.turnover.toFixed(2)} เท่า
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 print-card">
          <p className="text-xs font-medium text-slate-500">งบสั่งซื้อเติมสต็อกโดยประมาณ</p>
          <p className="mt-2 font-mono text-xl font-bold text-amber-600 tabular-nums">
            {formatCurrencyTHB(kpi.estimatedReorderCost)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            สำหรับ {kpi.outCount + kpi.lowCount} รายการที่ต้องเติม
          </p>
        </div>
      </div>

      {/* Workspace Integration Row (Google Sheets Sync + Daily Gmail Status) */}
      {canManageIntegrations && (
        <div className="grid lg:grid-cols-12 gap-6 no-print">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Sheet className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">เชื่อมต่อ Google Sheets (3 แท็บอัตโนมัติ)</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ซิงก์แท็บ Inventory, Movements และ KPI_Executive เพื่อใช้แชร์หรือทำกราฟต่อได้ฟรี
                  </p>
                </div>
              </div>
              {settings.spreadsheetUrl && (
                <a
                  href={settings.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
                >
                  เปิดชีต
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            {!hasWorkspaceToken && (
              <div className="mt-4 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-900">
                <span>เซสชันสิทธิ์ Google Sheets / Gmail ถูกเคลียร์เมื่อรีโหลดหน้า กดเชื่อมต่อเพื่อซิงก์และส่งอีเมล</span>
                <button
                  type="button"
                  onClick={onReconnectGoogle}
                  className="px-3 py-1.5 bg-amber-600 text-white font-semibold rounded-md hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  เชื่อมต่อ Google
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={sheetIdInput}
                onChange={(e) => setSheetIdInput(e.target.value)}
                placeholder="ระบุ Spreadsheet ID ที่มีอยู่ (หรือเว้นว่างเพื่อสร้างไฟล์ใหม่)"
                className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
              />
              <button
                type="button"
                onClick={() => onSyncGoogleSheet(sheetIdInput.trim() ? 'existing' : 'new', sheetIdInput.trim(), kpiRowsForSheets)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {sheetIdInput.trim() ? 'ซิงก์ไปยังชีตนี้' : 'สร้างชีตใหม่และซิงก์'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">ตารางส่งรายงานประจำวันผ่าน Gmail</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                สถานะ: <span className="font-semibold text-slate-900">{settings.dailyReportEnabled ? `เปิดแจ้งเตือนเวลา ${settings.dailyReportTime} น.` : 'ปิดการแจ้งเตือนอัตโนมัติ'}</span>
                <br />
                ผู้รับ ({settings.alertRecipients.length}): {settings.alertRecipients.length > 0 ? settings.alertRecipients.join(', ') : 'ยังไม่ได้ระบุอีเมลผู้รับ'}
                <br />
                ส่งล่าสุด: <span className="font-mono">{settings.lastDailyReportDate || 'ยังไม่เคยส่ง'}</span>
              </p>
            </div>
            <p className="mt-3 text-[11px] text-slate-400">
              เพื่อความปลอดภัย แอปจะขอให้คุณกดยืนยันก่อนส่งอีเมลทุกครั้งเมื่อถึงเวลาที่กำหนด
            </p>
          </div>
        </div>
      )}

      {/* Charts + Top Cost Drivers */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 print-card">
          <h3 className="text-sm font-bold text-slate-900">วิเคราะห์ค่าใช้จ่ายและมูลค่าคงเหลือตามหมวดหมู่</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">เปรียบเทียบมูลค่าคงเหลือ ต้นทุนซื้อเข้า และมูลค่าเบิกใช้ (บาท)</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={kpi.categoryBreakdown} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v: number) => formatCompactNumber(v)}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={50}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatCurrencyTHB(Number(value ?? 0)),
                    name === 'stockValue' ? 'มูลค่าคงเหลือ' : name === 'purchaseSpend' ? 'ต้นทุนซื้อเข้า' : 'มูลค่าเบิกใช้',
                  ]}
                  contentStyle={{ borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
                <Bar dataKey="stockValue" fill="#0f172a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="purchaseSpend" fill="#0d9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="consumptionCost" fill="#d97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden print-card">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">สินค้าที่มีมูลค่าเงินทุนจมสูงสุด</h3>
            <p className="text-xs text-slate-500 mt-0.5">8 อันดับแรกสำหรับพิจารณาควบคุมงบประมาณ</p>
          </div>
          <div className="divide-y divide-slate-100">
            {kpi.topCostProducts.map((p, idx) => (
              <div key={p.id} className="px-6 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">
                    {idx + 1}. {p.name}
                  </div>
                  <div className="text-xs font-mono text-slate-500">
                    {p.sku} · {formatNumber(p.quantity)} {p.unit} × {formatCurrencyTHB(p.unitCost)}
                  </div>
                </div>
                <div className="font-mono tabular-nums text-xs font-bold text-slate-900 whitespace-nowrap shrink-0">
                  {formatCurrencyTHB(p.totalValue)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Movement Audit Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-card">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">ประวัติความเคลื่อนไหวสต็อกล่าสุด</h3>
            <p className="text-xs text-slate-500 mt-0.5">รายการรับเข้า เบิกออก และปรับยอดที่ตรวจสอบย้อนหลังได้</p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">{movements.length} รายการ</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                <th className="py-2.5 px-4">วันเวลา</th>
                <th className="py-2.5 px-4">สินค้า</th>
                <th className="py-2.5 px-4">ประเภท</th>
                <th className="py-2.5 px-4 text-right">จำนวน</th>
                <th className="py-2.5 px-4 text-right">คงเหลือใหม่</th>
                <th className="py-2.5 px-4 text-right">มูลค่ารวม</th>
                <th className="py-2.5 px-4">ผู้บันทึก / หมายเหตุ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">ยังไม่มีประวัติการเคลื่อนไหว</td>
                </tr>
              ) : (
                movements.slice(0, 30).map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                      {formatDateTimeTH(m.createdAt ?? null)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-slate-900">{m.productName}</span>
                      <span className="ml-1.5 font-mono text-slate-400">{m.sku}</span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                      <span className={m.type === 'IN' ? 'text-emerald-700' : m.type === 'OUT' ? 'text-red-600' : 'text-slate-700'}>
                        {getMovementTypeLabel(m.type)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatNumber(m.quantity)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(m.newQty)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrencyTHB(m.totalValue)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-[260px] truncate">
                      {m.recordedByName} {m.note ? `· ${m.note}` : ''}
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
