import { BarChart3, Mail, Sheet, ShieldCheck } from 'lucide-react';
import heroImage from '../assets/images/warehouse_editorial_hero_1798438321730.jpg';

interface SignedOutLandingProps {
  onSignIn: (mode?: 'user' | 'admin') => void;
  isSigningIn: boolean;
  signingInMode?: 'user' | 'admin' | null;
  notice: string | null;
}

const HERO_IMAGE = heroImage;

export function SignedOutLanding({
  onSignIn,
  isSigningIn,
  signingInMode,
  notice,
}: SignedOutLandingProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            StockPulse
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              ความสามารถ
            </a>
            <a href="#integrations" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              การเชื่อมต่อ
            </a>
            <a href="#roles" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              สิทธิ์การใช้งาน
            </a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSignIn('user')}
              disabled={isSigningIn}
              className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {isSigningIn && signingInMode === 'user' ? 'กำลังเข้า...' : 'เข้าสู่ระบบ'}
            </button>
            <button
              type="button"
              onClick={() => onSignIn('admin')}
              disabled={isSigningIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{isSigningIn && signingInMode === 'admin' ? 'กำลังเข้า...' : 'Admin'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center">
        <section className="max-w-7xl mx-auto w-full px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 items-stretch">
          {/* Left column: Clear value proposition & Official Google Sign-In button */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-teal-700 tracking-wide">
              ระบบบริหารคลังสินค้าเรียลไทม์ · ใช้งานได้ฟรี
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-slate-900 leading-[1.2]" style={{ textWrap: 'balance' }}>
              บันทึกสต็อกสด วิเคราะห์ KPI และแจ้งเตือนผ่าน Gmail ในที่เดียว
            </h1>
            <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
              เชื่อมต่อฐานข้อมูลแบบเรียลไทม์เพื่อแสดงกราฟยอดคงเหลือทันที พร้อมระบบแจ้งเตือนเมื่อสินค้าใกล้หมดและส่งอีเมลสรุปประจำวัน รวมถึงซิงก์ข้อมูลไปยัง Google Sheets สำหรับผู้บริหารและหัวหน้าคลัง
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onSignIn('user')}
                disabled={isSigningIn}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn && signingInMode === 'user' ? 'กำลังเชื่อมต่อบัญชี Google...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSignIn('admin')}
                disabled={isSigningIn}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 text-sm font-semibold text-white bg-slate-900 border border-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{isSigningIn && signingInMode === 'admin' ? 'กำลังเข้าสู่ระบบ Admin...' : 'เข้าสู่ระบบ Admin'}</span>
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              ปุ่ม <span className="font-semibold text-slate-700">เข้าสู่ระบบ Admin</span> สงวนไว้สำหรับผู้ดูแลระบบหลัก 1 บัญชี (<span className="font-mono">sarawut193543@gmail.com</span>) · เชื่อมต่อ Gmail และ Google Sheets เฉพาะเมื่อคุณยืนยันเท่านั้น
            </p>

            {notice && (
              <p className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                {notice}
              </p>
            )}
          </div>

          {/* Right column: Crisp warehouse photography with fallback */}
          <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 bg-slate-200 min-h-[280px] lg:min-h-[380px]">
            <img
              src={HERO_IMAGE}
              alt="คลังสินค้าสมัยใหม่ที่เป็นระเบียบและเชื่อมต่อข้อมูลเรียลไทม์"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent flex items-end p-6">
              <div className="text-white">
                <p className="text-sm font-semibold">คลังสินค้าเชื่อมต่อแบบเรียลไทม์</p>
                <p className="text-xs text-slate-200 mt-1">
                  ทุกการรับเข้า เบิกออก และปรับยอดถูกบันทึกทันทีพร้อมแจ้งเตือนสินค้าหมดสต็อก
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Clean 4-column capability strip below hero split */}
        <section id="features" className="border-t border-slate-200 bg-white">
          <div className="max-w-7xl mx-auto px-6 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div id="integrations">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">กราฟและแดชบอร์ดสด</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                ติดตามยอดคงเหลือ มูลค่าสต็อก และอัตราเบิกใช้แบบเรียลไทม์ทันทีที่บันทึก
              </p>
            </div>
            <div>
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Mail className="w-4 h-4" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">แจ้งเตือนและรายงาน Gmail</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                แจ้งเตือนเมื่อสินค้าหมดสต็อกและส่งรายงานสรุปยอดประจำวันตรงถึงผู้บริหาร
              </p>
            </div>
            <div>
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <Sheet className="w-4 h-4" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">ซิงก์ Google Sheets</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                สร้างและอัปเดตตารางสต็อก ประวัติความเคลื่อนไหว และรายงาน KPI ลงสเปรดชีต
              </p>
            </div>
            <div id="roles">
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-slate-900">Admin Panel แยกสิทธิ์</h2>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                กำหนดสิทธิ์ผู้ดูแลระบบ หัวหน้าคลัง พนักงาน และผู้ดูรายงานได้ชัดเจนปลอดภัย
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>StockPulse · ระบบบริหารจัดการคลังสินค้าและวิเคราะห์ KPI</span>
          <span>เชื่อมต่อด้วยบัญชี Google, Gmail และ Google Sheets</span>
        </div>
      </footer>
    </div>
  );
}
