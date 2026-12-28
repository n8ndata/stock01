import { useEffect, useState, type FormEvent } from 'react';
import { ShieldAlert, UserCog, X } from 'lucide-react';
import {
  isBootstrappedAdminEmail,
  VALIDATION,
  type UserProfile,
  type UserRole,
} from '../types';
import { getRoleLabel } from '../lib/format';

interface AdminUserEditModalProps {
  user: UserProfile | null;
  isSelf: boolean;
  onClose: () => void;
  onSaveUser: (
    uid: string,
    patch: Pick<UserProfile, 'displayName' | 'email' | 'role' | 'department' | 'active'>,
    newPassword?: string,
  ) => Promise<void>;
}

export function AdminUserEditModal({
  user,
  isSelf,
  onClose,
  onSaveUser,
}: AdminUserEditModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [active, setActive] = useState(true);
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName);
    setEmail(user.email);
    setDepartment(user.department);
    setRole(user.role);
    setActive(user.active);
    setNewPassword('');
    setError(null);
  }, [user]);

  if (!user) return null;

  const isRootAdmin = isBootstrappedAdminEmail(user.email) || isSelf;
  const availableRoles: UserRole[] = isRootAdmin ? ['admin'] : ['manager', 'staff', 'viewer'];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = displayName.trim().slice(0, VALIDATION.DISPLAY_NAME_MAX);
    const cleanEmail = email.trim().slice(0, VALIDATION.EMAIL_MAX);
    const cleanDept = department.trim().slice(0, VALIDATION.DEPT_MAX);

    if (!cleanName) {
      setError('กรุณาระบุชื่อผู้ใช้');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('กรุณาระบุรูปแบบอีเมลให้ถูกต้อง');
      return;
    }
    if (newPassword && newPassword.length < 6) {
      setError('รหัสผ่านแอปใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }

    try {
      setSaving(true);
      await onSaveUser(
        user.uid,
        {
          displayName: cleanName,
          email: cleanEmail,
          department: cleanDept,
          role: isRootAdmin ? 'admin' : role,
          active: isRootAdmin ? true : active,
        },
        newPassword || undefined,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลผู้ใช้ได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-user-edit-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              <UserCog className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="admin-user-edit-title" className="text-base font-bold text-slate-900">
                แก้ไขข้อมูลผู้ใช้งานทั้งหมด
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate">UID: {user.uid}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ชื่อผู้ใช้ (Username) *
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={VALIDATION.DISPLAY_NAME_MAX}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                แผนก
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                maxLength={VALIDATION.DEPT_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              อีเมล (Email ในระบบ) *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={VALIDATION.EMAIL_MAX}
              required
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              แก้ไขได้เพื่ออัปเดตอีเมลแสดงผล/ติดต่อในระบบ (บัญชี Google ที่ใช้ยืนยันตัวตนตอนล็อกอินยังคงอ้างอิงจาก Google Sign-In)
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                บทบาท / สิทธิ์
              </label>
              <select
                value={isRootAdmin ? 'admin' : role}
                disabled={isRootAdmin}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 disabled:bg-slate-50 disabled:opacity-70"
              >
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {r === 'admin' ? `${getRoleLabel(r)} (มีได้ 1 บัญชีเท่านั้น)` : getRoleLabel(r)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <label className="inline-flex items-center gap-2 px-3 py-2 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRootAdmin ? true : active}
                  disabled={isRootAdmin}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-teal-600"
                />
                <span>{isRootAdmin || active ? 'เปิดใช้งานบัญชี' : 'ระงับสิทธิ์'}</span>
              </label>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ตั้ง / เปลี่ยนรหัสผ่านแอปใหม่ (เว้นว่างไว้หากไม่ต้องการเปลี่ยน)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="อย่างน้อย 6 ตัวอักษร (เข้ารหัส SHA-256 + salt)"
              autoComplete="new-password"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไขทั้งหมด'}
          </button>
        </div>
      </form>
    </div>
  );
}
