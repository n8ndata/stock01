import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'manager' | 'staff' | 'viewer';
export type MovementType = 'IN' | 'OUT' | 'ADJUST';
export type ReportLogType = 'OUT_OF_STOCK_ALERT' | 'LOW_STOCK_ALERT' | 'DAILY_SUMMARY' | 'SHEETS_SYNC';
export type ReportLogStatus = 'SENT' | 'FAILED';

// Validation constants mirrored verbatim from firebase-blueprint.json
export const VALIDATION = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SKU_PATTERN: /^[A-Za-z0-9\-_]+$/,
  TIME_PATTERN: /^([01]\d|2[0-3]):[0-5]\d$/,
  SKU_MAX: 40,
  NAME_MAX: 140,
  CATEGORY_MAX: 60,
  UNIT_MAX: 30,
  SUPPLIER_MAX: 120,
  LOCATION_MAX: 80,
  NOTE_MAX: 300,
  DEPT_MAX: 80,
  COMPANY_MAX: 120,
  EMAIL_MAX: 160,
  RECIPIENTS_MAX: 10,
  DISPLAY_NAME_MAX: 120,
  SPREADSHEET_ID_MAX: 128,
  SPREADSHEET_URL_MAX: 300,
  SUBJECT_MAX: 200,
  SUMMARY_MAX: 500,
  MAX_QTY: 100000000,
  MAX_VALUE: 10000000000,
} as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'Sarawut193543@gmail.com';

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase());
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  department: string;
  active: boolean;
  lastLoginAt?: Timestamp | null;
  hasAppPassword?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserSecret {
  uid: string;
  passwordSalt: string;
  passwordHash: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: Timestamp | null;
}

export type LoginMethod = 'GOOGLE' | 'APP_PASSWORD_UNLOCK';

export interface LoginLog {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  method: LoginMethod;
  deviceInfo: string;
  createdAt?: Timestamp | null;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  unitCost: number;
  supplier: string;
  location: string;
  isActive: boolean;
  updatedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StockMovement {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  category: string;
  type: MovementType;
  quantity: number;
  unitCost: number;
  totalValue: number;
  previousQty: number;
  newQty: number;
  note: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: Timestamp | null;
}

export interface AppSettings {
  companyName: string;
  alertRecipients: string[];
  dailyReportEnabled: boolean;
  dailyReportTime: string; // HH:mm
  monthlyBudget: number;
  spreadsheetId: string;
  spreadsheetUrl: string;
  lastDailyReportDate: string; // YYYY-MM-DD
  updatedBy: string;
  updatedAt?: Timestamp | null;
}

export interface ReportLog {
  id: string;
  type: ReportLogType;
  recipients: string[];
  subject: string;
  summary: string;
  status: ReportLogStatus;
  sentByUid: string;
  sentByName: string;
  createdAt?: Timestamp | null;
}

export type AppView = 'dashboard' | 'withdraw' | 'inventory' | 'reports' | 'admin';

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  detailItems?: string[];
  confirmLabel: string;
  tone?: 'primary' | 'danger' | 'warning';
  onConfirm: () => Promise<void> | void;
}
