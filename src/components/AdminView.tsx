import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Download,
  Edit3,
  KeyRound,
  Package,
  Plus,
  Save,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  isBootstrappedAdminEmail,
  VALIDATION,
  type AppSettings,
  type LoginLog,
  type MovementType,
  type Product,
  type ReportLog,
  type StockMovement,
  type UserProfile,
  type UserRole,
} from '../types';
import {
  downloadCSVFile,
  formatCurrencyTHB,
  formatDateTimeTH,
  formatNumber,
  getMovementTypeLabel,
  getRoleLabel,
  getTodayISODate,
  sanitizeEmailList,
} from '../lib/format';
import { AdminPasswordModal } from './AdminPasswordModal';
import { AdminUserEditModal } from './AdminUserEditModal';

interface AdminViewProps {
  products: Product[];
  movements: StockMovement[];
  users: UserProfile[];
  loginLogs: LoginLog[];
  settings: AppSettings;
  reportLogs: ReportLog[];
  currentUserId: string;
  userRole: UserRole;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (product: Product) => void;
  onQuickMove: (productId: string, type: MovementType) => void;
  onUpdateUser: (
    uid: string,
    patch: Pick<UserProfile, 'displayName' | 'email' | 'role' | 'department' | 'active'>,
    newPassword?: string,
  ) => Promise<void>;
  onSetUserPassword: (uid: string, newPassword: string) => Promise<void>;
  onClearUserPassword: (uid: string) => Promise<void>;
  onSaveSettings: (next: Omit<AppSettings, 'updatedAt' | 'updatedBy'>) => Promise<void>;
}

type AdminTab = 'products' | 'users' | 'logins' | 'settings';

export function AdminView({
  products,
  movements,
  users,
  loginLogs,
  settings,
  reportLogs,
  currentUserId,
  userRole,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onQuickMove,
  onUpdateUser,
  onSetUserPassword,
  onClearUserPassword,
  onSaveSettings,
}: AdminViewProps) {
  const isAdmin = userRole === 'admin';
  const [tab, setTab] = useState<AdminTab>('users');
  const [userSearch, setUserSearch] = useState('');
  const [loginSearch, setLoginSearch] = useState('');
  const [passwordTarget, setPasswordTarget] = useState<UserProfile | null>(null);
  const [editUserTarget, setEditUserTarget] = useState<UserProfile | null>(null);

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [recipientsText, setRecipientsText] = useState(settings.alertRecipients.join(', '));
  const [dailyReportEnabled, setDailyReportEnabled] = useState(settings.dailyReportEnabled);
  const [dailyReportTime, setDailyReportTime] = useState(settings.dailyReportTime);
  const [monthlyBudget, setMonthlyBudget] = useState(String(settings.monthlyBudget));
  const [spreadsheetId, setSpreadsheetId] = useState(settings.spreadsheetId);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    setCompanyName(settings.companyName);
    setRecipientsText(settings.alertRecipients.join(', '));
    setDailyReportEnabled(settings.dailyReportEnabled);
    setDailyReportTime(settings.dailyReportTime);
    setMonthlyBudget(String(settings.monthlyBudget));
    setSpreadsheetId(settings.spreadsheetId);
  }, [settings]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const filteredLoginLogs = useMemo(() => {
    const q = loginSearch.trim().toLowerCase();
    if (!q) return loginLogs;
    return loginLogs.filter(
      (l) =>
        l.displayName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.deviceInfo.toLowerCase().includes(q),
    );
  }, [loginLogs, loginSearch]);

  const loginStats = useMemo(() => {
    const today = getTodayISODate();
    let todayCount = 0;
    for (const log of loginLogs) {
      const dt = log.createdAt?.toDate ? log.createdAt.toDate() : null;
      if (!dt) continue;
      const d = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      if (d === today) todayCount += 1;
    }
    const passwordUsers = users.filter((u) => u.hasAppPassword).length;
    return {
      totalUsers: users.length,
      todayLogins: todayCount,
      passwordUsers,
    };
  }, [loginLogs, users]);

  const handleExportLoginLogs = () => {
    downloadCSVFile(
      `stockpulse-login-logs-${getTodayISODate()}.csv`,
      ['วันเวลา', 'ชื่อผู้ใช้', 'อีเมล', 'สิทธิ์', 'วิธีการเข้าใช้', 'อุปกรณ์'],
      filteredLoginLogs.map((l) => [
        formatDateTimeTH(l.createdAt ?? null),
        l.displayName,
        l.email,
        getRoleLabel(l.role),
        l.method === 'APP_PASSWORD_UNLOCK' ? 'ยืนยันรหัสผ่านแอป' : 'Google Sign-In',
        l.deviceInfo,
      ]),
    );
  };

  const handleSaveSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    const cleanedRecipients = sanitizeEmailList(recipientsText);
    const budgetNum = Number(monthlyBudget);

    if (!companyName.trim()) {
      setSettingsMsg('กรุณาระบุชื่อบริษัทหรือคลังสินค้า');
      return;
    }
    if (!VALIDATION.TIME_PATTERN.test(dailyReportTime)) {
      setSettingsMsg('รูปแบบเวลาต้องเป็น HH:mm (เช่น 18:00)');
      return;
    }
    if (!Number.isFinite(budgetNum) || budgetNum < 0) {
      setSettingsMsg('งบประมาณรายเดือนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    const cleanSheetId = spreadsheetId.trim().slice(0, VALIDATION.SPREADSHEET_ID_MAX);
    const sheetUrl = cleanSheetId
      ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cleanSheetId)}/edit`
      : '';

    try {
      setSavingSettings(true);
      await onSaveSettings({
        companyName: companyName.trim().slice(0, VALIDATION.COMPANY_MAX),
        alertRecipients: cleanedRecipients,
        dailyReportEnabled,
        dailyReportTime,
        monthlyBudget: budgetNum,
        spreadsheetId: cleanSheetId,
        spreadsheetUrl: sheetUrl,
        lastDailyReportDate: settings.lastDailyReportDate,
      });
      setSettingsMsg('บันทึกการตั้งค่าระบบเรียบร้อยแล้ว');
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'users' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              ผู้ใช้และรหัสผ่าน ({users.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'products' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            จัดการสินค้า ({products.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('logins')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'logins' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              การเข้าใช้งาน ({loginLogs.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('settings')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'settings' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            แจ้งเตือน & ประวัติส่งรายงาน
          </button>
        </div>

        {tab === 'products' && (
          <button
            type="button"
            onClick={onAddProduct}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            เพิ่มสินค้าใหม่
          </button>
        )}
      </div>

      {/* Products Management Tab */}
      {tab === 'products' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">ฐานข้อมูลสินค้าหลัก (แก้ไขได้ทุกอย่าง)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Admin สามารถเพิ่ม แก้ไข รับเข้า เบิกออก ปรับยอด ลบ และจัดการต้นทุนต่อหน่วยของสินค้าทั้งหมด
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">ชื่อสินค้า</th>
                  <th className="py-2.5 px-4 text-right">คงเหลือ / ขั้นต่ำ</th>
                  <th className="py-2.5 px-4 text-right">ต้นทุน/หน่วย</th>
                  <th className="py-2.5 px-4">สถานะ</th>
                  <th className="py-2.5 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      ยังไม่มีสินค้า กดปุ่ม &quot;เพิ่มสินค้าใหม่&quot; ด้านบนเพื่อเริ่มต้น
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{p.sku}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">{p.category} · {p.supplier || '-'}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {formatNumber(p.quantity)} / {formatNumber(p.minStock)} {p.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {formatCurrencyTHB(p.unitCost)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span className={p.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                          {p.isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onQuickMove(p.id, 'IN')}
                          className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                          title="รับเข้า"
                        >
                          <ArrowDownLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickMove(p.id, 'OUT')}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer ml-0.5"
                          title="เบิกออก"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditProduct(p)}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer ml-0.5"
                          title="แก้ไข"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer ml-0.5"
                          title="ลบ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users, RBAC & App Password Management Tab (Admin Only) */}
      {tab === 'users' && isAdmin && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">จัดการผู้ใช้ สิทธิ์การใช้งาน และรหัสผ่านทุกคนในระบบ</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                กำหนดผู้ดูแลระบบ (Admin) หลักได้ 1 บัญชีเท่านั้นคือ <span className="font-mono font-semibold text-slate-700">sarawut193543@gmail.com</span> · แก้ไขชื่อผู้ใช้ อีเมล แผนก บทบาท และรหัสผ่านแอปได้ทั้งหมด
              </p>
            </div>
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="ค้นหาชื่อ อีเมล หรือแผนก..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">ชื่อผู้ใช้ / อีเมล</th>
                  <th className="py-2.5 px-4">แผนก</th>
                  <th className="py-2.5 px-4">บทบาท / สิทธิ์</th>
                  <th className="py-2.5 px-4">เข้าใช้ล่าสุด</th>
                  <th className="py-2.5 px-4">รหัสผ่านแอป</th>
                  <th className="py-2.5 px-4">สถานะ</th>
                  <th className="py-2.5 px-4 text-right">แก้ไขทั้งหมด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const isSelf = u.uid === currentUserId;
                  const isRootAdmin = isBootstrappedAdminEmail(u.email) || isSelf;
                  const roleChoices: UserRole[] = isRootAdmin
                    ? ['admin']
                    : ['manager', 'staff', 'viewer'];
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <input
                          key={`${u.uid}-name-${u.displayName}`}
                          type="text"
                          defaultValue={u.displayName}
                          onBlur={(e) => {
                            const val = e.target.value.trim().slice(0, VALIDATION.DISPLAY_NAME_MAX);
                            if (val && val !== u.displayName) {
                              void onUpdateUser(u.uid, {
                                displayName: val,
                                email: u.email,
                                role: isRootAdmin ? 'admin' : u.role,
                                department: u.department,
                                active: isRootAdmin ? true : u.active,
                              });
                            }
                          }}
                          aria-label={`แก้ไขชื่อของ ${u.email}`}
                          className="w-44 px-2 py-1 text-sm font-medium text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent hover:border-slate-200 focus:border-teal-600 rounded focus:outline-none"
                        />
                        <input
                          key={`${u.uid}-email-${u.email}`}
                          type="email"
                          defaultValue={u.email}
                          onBlur={(e) => {
                            const val = e.target.value.trim().slice(0, VALIDATION.EMAIL_MAX);
                            if (val && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) && val !== u.email) {
                              void onUpdateUser(u.uid, {
                                displayName: u.displayName,
                                email: val,
                                role: isRootAdmin ? 'admin' : u.role,
                                department: u.department,
                                active: isRootAdmin ? true : u.active,
                              });
                            }
                          }}
                          aria-label={`แก้ไขอีเมลของ ${u.displayName}`}
                          className="block w-48 px-2 py-0.5 text-xs font-mono text-slate-500 bg-transparent hover:bg-slate-50 focus:bg-white border border-transparent hover:border-slate-200 focus:border-teal-600 rounded focus:outline-none"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <input
                          key={`${u.uid}-dept-${u.department}`}
                          type="text"
                          defaultValue={u.department}
                          onBlur={(e) => {
                            const val = e.target.value.trim().slice(0, VALIDATION.DEPT_MAX);
                            if (val !== u.department) {
                              void onUpdateUser(u.uid, {
                                displayName: u.displayName,
                                email: u.email,
                                role: isRootAdmin ? 'admin' : u.role,
                                department: val,
                                active: isRootAdmin ? true : u.active,
                              });
                            }
                          }}
                          className="w-32 px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded focus:outline-none focus:bg-white focus:border-teal-600"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={isRootAdmin ? 'admin' : u.role}
                          disabled={isRootAdmin}
                          onChange={(e) => {
                            void onUpdateUser(u.uid, {
                              displayName: u.displayName,
                              email: u.email,
                              role: e.target.value as UserRole,
                              department: u.department,
                              active: u.active,
                            });
                          }}
                          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-600 disabled:bg-slate-50 disabled:opacity-70"
                        >
                          {roleChoices.map((r) => (
                            <option key={r} value={r}>
                              {r === 'admin' ? `${getRoleLabel(r)} (คนเดียว)` : getRoleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-500 whitespace-nowrap">
                        {formatDateTimeTH(u.lastLoginAt ?? u.updatedAt ?? null)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPasswordTarget(u)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                            u.hasAppPassword
                              ? 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {u.hasAppPassword ? 'เปลี่ยนรหัสผ่าน' : 'ตั้งรหัสผ่าน'}
                        </button>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isRootAdmin ? true : u.active}
                            disabled={isRootAdmin}
                            onChange={(e) => {
                              void onUpdateUser(u.uid, {
                                displayName: u.displayName,
                                email: u.email,
                                role: u.role,
                                department: u.department,
                                active: e.target.checked,
                              });
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-teal-600"
                          />
                          {isRootAdmin || u.active ? 'ใช้งานได้' : 'ระงับสิทธิ์'}
                        </label>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditUserTarget(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                          title="แก้ไขข้อมูลทั้งหมด"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          แก้ไข
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Login Activity & All Stock Movements Audit Tab (Admin Only) */}
      {tab === 'logins' && isAdmin && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">ผู้ใช้ในระบบทั้งหมด</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumber(loginStats.totalUsers)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">การเข้าใช้งานวันนี้</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-teal-700 tabular-nums">
                {formatNumber(loginStats.todayLogins)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500">ผู้ใช้ที่ตั้งรหัสผ่านแอปแล้ว</p>
              <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatNumber(loginStats.passwordUsers)}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">ประวัติการเข้าสู่ระบบทั้งหมด (Login Activity)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  แสดงชื่อผู้ใช้ อีเมล บทบาท วิธีการล็อกอิน อุปกรณ์ และวันเวลาแบบเรียลไทม์
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={loginSearch}
                    onChange={(e) => setLoginSearch(e.target.value)}
                    placeholder="ค้นหาชื่อ, อีเมล, อุปกรณ์..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportLoginLogs}
                  disabled={filteredLoginLogs.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <th className="py-2.5 px-4">วันเวลาเข้าใช้</th>
                    <th className="py-2.5 px-4">ชื่อผู้ใช้</th>
                    <th className="py-2.5 px-4">อีเมลล็อกอิน</th>
                    <th className="py-2.5 px-4">สิทธิ์</th>
                    <th className="py-2.5 px-4">วิธีการเข้าใช้</th>
                    <th className="py-2.5 px-4">อุปกรณ์</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLoginLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        ยังไม่มีบันทึกการเข้าสู่ระบบ
                      </td>
                    </tr>
                  ) : (
                    filteredLoginLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDateTimeTH(log.createdAt ?? null)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {log.displayName}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                          {log.email}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                          {getRoleLabel(log.role)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className={log.method === 'APP_PASSWORD_UNLOCK' ? 'text-teal-700 font-semibold' : 'text-slate-700'}>
                            {log.method === 'APP_PASSWORD_UNLOCK' ? 'ยืนยันรหัสผ่านแอป' : 'Google Sign-In'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                          {log.deviceInfo}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">ประวัติการเบิก/รับของทุกคนในระบบ</h2>
              <p className="text-xs text-slate-500 mt-0.5">ตรวจสอบว่าใครเป็นผู้เบิกหรือแก้ไขสต็อกรายการใด</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                    <th className="py-2.5 px-4">วันเวลา</th>
                    <th className="py-2.5 px-4">ผู้ดำเนินการ</th>
                    <th className="py-2.5 px-4">ประเภท</th>
                    <th className="py-2.5 px-4">สินค้า</th>
                    <th className="py-2.5 px-4 text-right">จำนวน</th>
                    <th className="py-2.5 px-4">หมายเหตุ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">ยังไม่มีความเคลื่อนไหว</td>
                    </tr>
                  ) : (
                    movements.slice(0, 40).map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {formatDateTimeTH(m.createdAt ?? null)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {m.recordedByName}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-semibold">
                          <span className={m.type === 'IN' ? 'text-emerald-700' : m.type === 'OUT' ? 'text-red-600' : 'text-slate-700'}>
                            {getMovementTypeLabel(m.type)}
                          </span>
                        </td>
                        <td className="py-2.5 px-4">
                          {m.productName} <span className="font-mono text-slate-400">{m.sku}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatNumber(m.quantity)}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 max-w-[220px] truncate">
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
      )}

      {/* Notification Settings & Report Audit Logs Tab */}
      {tab === 'settings' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveSettingsSubmit}
            className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-sm font-bold text-slate-900">ตั้งค่าการแจ้งเตือนและรายงานประจำวัน</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                กำหนดรายชื่ออีเมลผู้บริหาร งบประมาณรายเดือน และเวลาส่งรายงานผ่าน Gmail
              </p>
            </div>

            {settingsMsg && (
              <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
                {settingsMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">ชื่อองค์กร / คลังสินค้า</label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                maxLength={VALIDATION.COMPANY_MAX}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                อีเมลผู้รับแจ้งเตือนและรายงานประจำวัน (คั่นด้วยเครื่องหมาย , สูงสุด 10 อีเมล)
              </label>
              <textarea
                rows={3}
                value={recipientsText}
                onChange={(e) => setRecipientsText(e.target.value)}
                placeholder="executive@company.com, manager@company.com"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">งบประมาณซื้อเข้ารายเดือน (บาท)</label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">เวลาแจ้งเตือนส่งรายงานประจำวัน</label>
                <input
                  type="time"
                  value={dailyReportTime}
                  onChange={(e) => setDailyReportTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dailyReportEnabled}
                onChange={(e) => setDailyReportEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-600"
              />
              เปิดเตือนส่งรายงานสรุปยอดสินค้าประจำวันทาง Gmail ตามเวลาที่ตั้งไว้
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Google Sheets ID หลัก (ถ้ามี)</label>
              <input
                type="text"
                value={spreadsheetId}
                onChange={(e) => setSpreadsheetId(e.target.value)}
                maxLength={VALIDATION.SPREADSHEET_ID_MAX}
                placeholder="เว้นว่างไว้เพื่อกดสร้างชีตอัตโนมัติในหน้ารายงาน"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
            </button>
          </form>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">ประวัติการส่งอีเมลและซิงก์รายงาน</h2>
              <p className="text-xs text-slate-500 mt-0.5">บันทึกล่าสุด 30 รายการ</p>
            </div>
            {reportLogs.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                ยังไม่มีประวัติการส่งอีเมลหรือซิงก์ Google Sheets
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
                {reportLogs.map((log) => (
                  <li key={log.id} className="px-6 py-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 leading-snug">{log.subject}</span>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          log.status === 'SENT' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {log.status === 'SENT' ? 'สำเร็จ' : 'ล้มเหลว'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{log.summary}</p>
                    <div className="text-[11px] font-mono text-slate-400 mt-1">
                      {log.sentByName} · {formatDateTimeTH(log.createdAt ?? null)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <AdminPasswordModal
        open={Boolean(passwordTarget)}
        targetUser={passwordTarget}
        onClose={() => setPasswordTarget(null)}
        onSetPassword={onSetUserPassword}
        onClearPassword={onClearUserPassword}
      />

      <AdminUserEditModal
        user={editUserTarget}
        isSelf={Boolean(editUserTarget && editUserTarget.uid === currentUserId)}
        onClose={() => setEditUserTarget(null)}
        onSaveUser={onUpdateUser}
      />
    </div>
  );
}
