import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { VALIDATION, type Product } from '../types';

export interface ProductFormValues {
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
}

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  categories: string[];
  onClose: () => void;
  onSubmit: (values: ProductFormValues) => Promise<void>;
}

const DEFAULT_CATEGORIES = [
  'บรรจุภัณฑ์',
  'อุปกรณ์สำนักงาน',
  'อุปกรณ์ไฟฟ้า',
  'สุขอนามัย',
  'ความปลอดภัย',
  'ไอทีและเครื่องพิมพ์',
  'วัตถุดิบ',
  'สินค้าสำเร็จรูป',
];

export function ProductFormModal({
  open,
  editingProduct,
  categories,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('บรรจุภัณฑ์');
  const [unit, setUnit] = useState('ชิ้น');
  const [quantity, setQuantity] = useState('0');
  const [minStock, setMinStock] = useState('10');
  const [unitCost, setUnitCost] = useState('0');
  const [supplier, setSupplier] = useState('');
  const [location, setLocation] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingProduct) {
      setSku(editingProduct.sku);
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setUnit(editingProduct.unit);
      setQuantity(String(editingProduct.quantity));
      setMinStock(String(editingProduct.minStock));
      setUnitCost(String(editingProduct.unitCost));
      setSupplier(editingProduct.supplier);
      setLocation(editingProduct.location);
      setIsActive(editingProduct.isActive);
    } else {
      setSku('');
      setName('');
      setCategory(categories[0] || 'บรรจุภัณฑ์');
      setUnit('ชิ้น');
      setQuantity('0');
      setMinStock('10');
      setUnitCost('0');
      setSupplier('');
      setLocation('');
      setIsActive(true);
    }
  }, [open, editingProduct, categories]);

  if (!open) return null;

  const categoryOptions = Array.from(new Set([...DEFAULT_CATEGORIES, ...categories, category])).filter(Boolean);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanSku = sku.trim().toUpperCase();
    const cleanName = name.trim();
    const cleanCategory = category.trim();
    const cleanUnit = unit.trim();
    const qtyNum = Number(quantity);
    const minNum = Number(minStock);
    const costNum = Number(unitCost);

    if (!cleanSku || cleanSku.length > VALIDATION.SKU_MAX || !VALIDATION.SKU_PATTERN.test(cleanSku)) {
      setError('รหัส SKU ต้องใช้ตัวอักษรภาษาอังกฤษ ตัวเลข ขีดกลาง (-) หรือขีดล่าง (_) ไม่เกิน 40 ตัวอักษร');
      return;
    }
    if (!cleanName || cleanName.length > VALIDATION.NAME_MAX) {
      setError('กรุณาระบุชื่อสินค้า (ไม่เกิน 140 ตัวอักษร)');
      return;
    }
    if (!cleanCategory || cleanCategory.length > VALIDATION.CATEGORY_MAX) {
      setError('กรุณาระบุหมวดหมู่สินค้า');
      return;
    }
    if (!cleanUnit || cleanUnit.length > VALIDATION.UNIT_MAX) {
      setError('กรุณาระบุหน่วยนับ');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum < 0 || qtyNum > VALIDATION.MAX_QTY) {
      setError('จำนวนคงเหลือต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    if (!Number.isFinite(minNum) || minNum < 0 || minNum > VALIDATION.MAX_QTY) {
      setError('จุดสั่งซื้อขั้นต่ำต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }
    if (!Number.isFinite(costNum) || costNum < 0 || costNum > VALIDATION.MAX_QTY) {
      setError('ต้นทุนต่อหน่วยต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    try {
      setSaving(true);
      await onSubmit({
        sku: cleanSku,
        name: cleanName,
        category: cleanCategory,
        unit: cleanUnit,
        quantity: qtyNum,
        minStock: minNum,
        unitCost: costNum,
        supplier: supplier.trim().slice(0, VALIDATION.SUPPLIER_MAX),
        location: location.trim().slice(0, VALIDATION.LOCATION_MAX),
        isActive,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกข้อมูลสินค้าไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {editingProduct ? 'แก้ไขข้อมูลสินค้า' : 'เพิ่มสินค้าใหม่เข้าคลัง'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                รหัส SKU <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="เช่น PKG-BOX-01"
                maxLength={VALIDATION.SKU_MAX}
                required
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                หมวดหมู่ <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                list="stock-category-options"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                maxLength={VALIDATION.CATEGORY_MAX}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
              <datalist id="stock-category-options">
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              ชื่อสินค้า <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น กล่องพัสดุลูกฟูก 5 ชั้น ไซส์ M"
              maxLength={VALIDATION.NAME_MAX}
              required
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
          </div>

          <div className="grid sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">คงเหลือ</label>
              <input
                type="number"
                min="0"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">จุดแจ้งเตือนขั้นต่ำ</label>
              <input
                type="number"
                min="0"
                step="any"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">หน่วยนับ</label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                maxLength={VALIDATION.UNIT_MAX}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">ต้นทุน/หน่วย (฿)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">ผู้จัดจำหน่าย</label>
              <input
                type="text"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="ชื่อบริษัทคู่ค้า"
                maxLength={VALIDATION.SUPPLIER_MAX}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">ตำแหน่งจัดเก็บ</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="เช่น A1-02"
                maxLength={VALIDATION.LOCATION_MAX}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
              />
            </div>
          </div>

          {editingProduct && (
            <label className="flex items-center gap-2.5 pt-1 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-600"
              />
              เปิดใช้งานสินค้านี้ในระบบคลังสินค้า
            </label>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer disabled:opacity-50"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-50"
          >
            {saving ? 'กำลังบันทึก...' : editingProduct ? 'บันทึกการแก้ไข' : 'เพิ่มสินค้า'}
          </button>
        </div>
      </form>
    </div>
  );
}
