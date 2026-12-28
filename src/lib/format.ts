import type { Product, StockMovement, UserRole } from '../types';

export function formatCurrencyTHB(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('th-TH', {
    style: 'currency',
    currency: 'THB',
    maximumFractionDigits: safe >= 1000 ? 0 : 2,
  }).format(safe);
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('th-TH').format(safe);
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

export function formatDateTimeTH(dateInput?: Date | { toDate?: () => Date } | null): string {
  if (!dateInput) return '-';
  const date = typeof dateInput === 'object' && 'toDate' in dateInput && typeof dateInput.toDate === 'function'
    ? dateInput.toDate()
    : dateInput instanceof Date
      ? dateInput
      : null;
  if (!date || Number.isNaN(date.getTime())) return '-';
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getTodayISODate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getStockStatus(product: Pick<Product, 'quantity' | 'minStock'>): 'out' | 'low' | 'ok' {
  if (product.quantity <= 0) return 'out';
  if (product.quantity <= product.minStock) return 'low';
  return 'ok';
}

export function getStockStatusLabel(status: 'out' | 'low' | 'ok'): string {
  if (status === 'out') return 'หมดสต็อก';
  if (status === 'low') return 'ใกล้หมด';
  return 'ปกติ';
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'admin':
      return 'ผู้ดูแลระบบ (Admin)';
    case 'manager':
      return 'หัวหน้าคลัง / ผู้บริหาร';
    case 'staff':
      return 'พนักงานคลังสินค้า';
    case 'viewer':
      return 'ผู้ดูรายงาน';
  }
}

export function getMovementTypeLabel(type: StockMovement['type']): string {
  switch (type) {
    case 'IN':
      return 'รับเข้า';
    case 'OUT':
      return 'เบิกออก';
    case 'ADJUST':
      return 'ปรับยอด';
  }
}

export function escapeCSVCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCSVFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const bom = '\uFEFF';
  const lines = [
    headers.map(escapeCSVCell).join(','),
    ...rows.map((r) => r.map(escapeCSVCell).join(',')),
  ];
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function sanitizeEmailList(input: string): string[] {
  const raw = input
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(raw));
  return unique.filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)).slice(0, 10);
}

export interface StarterProductSeed {
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  minStock: number;
  unitCost: number;
  supplier: string;
  location: string;
}

// Optional starter catalog — ONLY inserted when an Admin explicitly clicks "โหลดข้อมูลตัวอย่างเริ่มต้น"
export const STARTER_PRODUCTS: StarterProductSeed[] = [
  {
    sku: 'PKG-BOX-M01',
    name: 'กล่องพัสดุลูกฟูก 5 ชั้น ไซส์ M',
    category: 'บรรจุภัณฑ์',
    unit: 'ใบ',
    quantity: 420,
    minStock: 150,
    unitCost: 14.5,
    supplier: 'ไทยแพ็คเกจจิ้ง จำกัด',
    location: 'A1-02',
  },
  {
    sku: 'PKG-TAPE-48',
    name: 'เทปใสปิดกล่อง 48 มม. x 100 หลา',
    category: 'บรรจุภัณฑ์',
    unit: 'ม้วน',
    quantity: 18,
    minStock: 40,
    unitCost: 29,
    supplier: 'ไทยแพ็คเกจจิ้ง จำกัด',
    location: 'A1-05',
  },
  {
    sku: 'OFF-PAP-A4',
    name: 'กระดาษถ่ายเอกสาร A4 80 แกรม',
    category: 'อุปกรณ์สำนักงาน',
    unit: 'รีม',
    quantity: 0,
    minStock: 25,
    unitCost: 125,
    supplier: 'ออฟฟิศโปร ซัพพลาย',
    location: 'B2-01',
  },
  {
    sku: 'ELC-BATT-AA',
    name: 'ถ่านอัลคาไลน์ AA (แพ็ค 4 ก้อน)',
    category: 'อุปกรณ์ไฟฟ้า',
    unit: 'แพ็ค',
    quantity: 12,
    minStock: 20,
    unitCost: 89,
    supplier: 'เพาเวอร์เทค กรุ๊ป',
    location: 'C1-03',
  },
  {
    sku: 'CLN-ALC-5L',
    name: 'แอลกอฮอล์ทำความสะอาด 75% (แกลลอน)',
    category: 'สุขอนามัย',
    unit: 'แกลลอน',
    quantity: 34,
    minStock: 12,
    unitCost: 310,
    supplier: 'คลีนแคร์ เคมิคอล',
    location: 'D1-01',
  },
  {
    sku: 'LBL-THM-100',
    name: 'สติกเกอร์บาร์โค้ดความร้อน 100x150 มม.',
    category: 'บรรจุภัณฑ์',
    unit: 'ม้วน',
    quantity: 0,
    minStock: 15,
    unitCost: 145,
    supplier: 'เลเบิลวัน ไทยแลนด์',
    location: 'A2-04',
  },
  {
    sku: 'SAF-GLV-L',
    name: 'ถุงมือไนไตรกันสารเคมี ไซส์ L',
    category: 'ความปลอดภัย',
    unit: 'กล่อง',
    quantity: 28,
    minStock: 15,
    unitCost: 220,
    supplier: 'เซฟตี้เฟิร์ส อินดัสทรี',
    location: 'D2-02',
  },
  {
    sku: 'IT-TNR-85A',
    name: 'ตลับหมึกเลเซอร์สีดำ รุ่น HP-85A',
    category: 'ไอทีและเครื่องพิมพ์',
    unit: 'ตลับ',
    quantity: 4,
    minStock: 6,
    unitCost: 1490,
    supplier: 'ดิจิทัลซัพพลาย โซลูชัน',
    location: 'C3-01',
  },
];
