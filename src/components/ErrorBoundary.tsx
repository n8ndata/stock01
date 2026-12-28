import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    isQuotaError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด';
    const isQuotaError = raw.toLowerCase().includes('quota exceeded');
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        friendly = parsed.error;
      }
    } catch {
      // Plain error string
    }
    return {
      hasError: true,
      message: friendly,
      isQuotaError,
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '', isQuotaError: false });
    window.location.reload();
  };

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-bold text-slate-900">
                {this.state.isQuotaError ? 'ใช้งานโควตาฟรีประจำวันเต็มแล้ว' : 'ไม่สามารถโหลดหน้านี้ได้ชั่วคราว'}
              </h1>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed break-words">
                {this.state.isQuotaError
                  ? 'ระบบฐานข้อมูลฟรีประจำวันถึงขีดจำกัดแล้ว โควตาจะรีเซ็ตใหม่อัตโนมัติในวันถัดไป (เวลาเที่ยงคืนตามเวลา Pacific)'
                  : this.state.message}
              </p>
              <button
                type="button"
                onClick={this.handleReload}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                ลองโหลดใหม่อีกครั้ง
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
