import { useState, type FormEvent } from 'react';
import { KeyRound, LogOut, ShieldAlert } from 'lucide-react';

interface AppPasswordLockModalProps {
  userName: string;
  userEmail: string;
  onVerify: (password: string) => Promise<boolean>;
  onLogout: () => void;
}

export function AppPasswordLockModal({
  userName,
  userEmail,
  onVerify,
  onLogout,
}: AppPasswordLockModalProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password.trim()) {
      setError('กรุณากรอกรหัสผ่านเข้าใช้งาน');
      return;
    }
    try {
      setChecking(true);
      const ok = await onVerify(password);
      if (!ok) {
        setError('รหัสผ่านไม่ถูกต้อง กรุณาลองอีกครั้งหรือติดต่อ Admin เพื่อรีเซ็ตรหัส');
        setPassword('');
      }
    } catch {
      setError('ไม่สามารถตรวจสอบรหัสผ่านได้ในขณะนี้');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-sm p-8 space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900">ยืนยันรหัสผ่านเข้าใช้งาน</h1>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {userName} · {userEmail}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          ผู้ดูแลระบบได้กำหนดรหัสผ่านเพิ่มเติมสำหรับบัญชีนี้ กรุณากรอกรหัสผ่านเพื่อปลดล็อกเข้าสู่ระบบ StockPulse
        </p>

        {error && (
          <div className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            รหัสผ่านเข้าใช้งาน StockPulse
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="กรอกรหัสผ่านที่ได้รับจาก Admin"
            autoFocus
            required
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            เปลี่ยนบัญชี
          </button>
          <button
            type="submit"
            disabled={checking}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            {checking ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
          </button>
        </div>
      </form>
    </div>
  );
}
