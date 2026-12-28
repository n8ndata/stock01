import { useEffect, useState, type FormEvent } from 'react';
import { KeyRound, ShieldAlert, ShieldCheck, X } from 'lucide-react';

interface AdminAccessModalProps {
  open: boolean;
  mode: 'setup' | 'verify';
  userEmail: string;
  currentUsername: string;
  onSetup: (username: string, newPassword: string) => Promise<void>;
  onVerify: (username: string, password: string) => Promise<boolean>;
  onCancel: () => void;
}

export function AdminAccessModal({
  open,
  mode,
  userEmail,
  currentUsername,
  onSetup,
  onVerify,
  onCancel,
}: AdminAccessModalProps) {
  const [username, setUsername] = useState(mode === 'setup' ? 'Sarawut' : currentUsername || 'Sarawut');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsername(mode === 'setup' ? 'Sarawut' : currentUsername || 'Sarawut');
    setPassword('');
    setConfirmPassword('');
    setError(null);
  }, [open, mode, currentUsername]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanUser = username.trim();

    if (!cleanUser) {
      setError('กรุณากรอกชื่อผู้ใช้ Admin');
      return;
    }
    if (!password) {
      setError('กรุณากรอกรหัสผ่าน Admin');
      return;
    }

    if (mode === 'setup') {
      if (password.length < 6) {
        setError('รหัสผ่าน Admin ต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
        return;
      }
      if (password !== confirmPassword) {
        setError('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
        return;
      }
      try {
        setSubmitting(true);
        await onSetup(cleanUser, password);
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกรหัสผ่าน Admin ได้');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    try {
      setSubmitting(true);
      const ok = await onVerify(cleanUser, password);
      if (!ok) {
        setError('ชื่อผู้ใช้หรือรหัสผ่าน Admin ไม่ถูกต้อง กรุณาลองอีกครั้ง');
        setPassword('');
      }
    } catch {
      setError('ไม่สามารถตรวจสอบสิทธิ์ Admin ได้ในขณะนี้');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-access-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              {mode === 'setup' ? <KeyRound className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 id="admin-access-title" className="text-base font-bold text-slate-900">
                {mode === 'setup' ? 'ตั้งรหัสผ่าน Admin เริ่มต้น' : 'เข้าสู่โหมด Admin'}
              </h2>
              <p className="text-xs text-slate-500 font-mono truncate">{userEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            {mode === 'setup'
              ? 'บัญชีผู้ดูแลระบบหลักมีได้ 1 บัญชีเท่านั้น กรุณากำหนดชื่อผู้ใช้และรหัสผ่านสำหรับเข้าหน้า Admin Panel ระบบจะเข้ารหัสแบบปลอดภัย (SHA-256 + salt) โดยไม่เก็บรหัสผ่านจริงไว้ในโค้ด'
              : 'กรุณายืนยันชื่อผู้ใช้และรหัสผ่าน Admin เพื่อเปิดใช้งานหน้าจัดการหลังบ้านทั้งหมด'}
          </p>

          {error && (
            <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ชื่อผู้ใช้ Admin (Username)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="เช่น Sarawut"
              autoComplete="username"
              required
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {mode === 'setup' ? 'ตั้งรหัสผ่าน Admin' : 'รหัสผ่าน Admin'}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="กรอกรหัสผ่าน"
              autoFocus
              autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
              required
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          {mode === 'setup' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                ยืนยันรหัสผ่าน Admin
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="กรอกรหัสผ่านอีกครั้ง"
                autoComplete="new-password"
                required
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'กำลังดำเนินการ...'
              : mode === 'setup'
                ? 'บันทึกรหัสผ่านและเข้า Admin'
                : 'เข้าสู่โหมด Admin'}
          </button>
        </div>
      </form>
    </div>
  );
}
