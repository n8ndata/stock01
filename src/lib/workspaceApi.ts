import type { Product, StockMovement } from '../types';
import { formatCurrencyTHB, formatDateTimeTH, formatNumber, getMovementTypeLabel, getStockStatus, getStockStatusLabel } from './format';

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'WorkspaceAuthError';
    this.status = status;
  }
}

// Safe UTF-8 Base64url encoding for Gmail API raw MIME payloads
function utf8ToBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Safe MIME header encoding (RFC 2047) so Thai email subjects render cleanly in all mail clients
function encodeMimeHeader(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function sendGmailHtmlEmail(params: {
  accessToken: string;
  to: string[];
  subject: string;
  htmlBody: string;
}): Promise<{ id: string }> {
  const { accessToken, to, subject, htmlBody } = params;
  const cleanRecipients = to.map((e) => e.trim()).filter(Boolean);
  if (cleanRecipients.length === 0) {
    throw new Error('กรุณาระบุอีเมลผู้รับอย่างน้อย 1 รายการ');
  }

  const mime = [
    `To: ${cleanRecipients.join(', ')}`,
    `Subject: ${encodeMimeHeader(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    htmlBody,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: utf8ToBase64Url(mime),
    }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new WorkspaceAuthError('สิทธิ์การเข้าถึง Gmail หมดอายุหรือไม่เพียงพอ กรุณากดเชื่อมต่อ Google อีกครั้ง', res.status);
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ส่งอีเมลผ่าน Gmail ไม่สำเร็จ (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as { id: string };
  return { id: data.id };
}

export function buildStockAlertEmailHtml(params: {
  companyName: string;
  outOfStock: Product[];
  lowStock: Product[];
  triggeredBy: string;
}): string {
  const { companyName, outOfStock, lowStock, triggeredBy } = params;
  const renderRows = (items: Product[], badgeColor: string, label: string) =>
    items
      .map(
        (p) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-family:monospace;color:#334155;">${escapeHtml(p.sku)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:500;">${escapeHtml(p.name)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:${badgeColor};">${formatNumber(p.quantity)} ${escapeHtml(p.unit)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;color:#475569;">${formatNumber(p.minStock)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:${badgeColor};font-weight:600;">${label}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#475569;">${escapeHtml(p.supplier || '-')}</td>
      </tr>`,
      )
      .join('');

  return `
  <div style="font-family:'IBM Plex Sans Thai',system-ui,-apple-system,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <div style="font-size:12px;letter-spacing:0.06em;color:#94a3b8;margin-bottom:4px;">${escapeHtml(companyName)}</div>
        <h2 style="margin:0;font-size:20px;font-weight:700;">แจ้งเตือนสถานะสินค้าคงคลังด่วน</h2>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;color:#334155;font-size:14px;">
          ตรวจพบรายการสินค้าหมดสต็อก <strong>${outOfStock.length} รายการ</strong> และใกล้หมด <strong>${lowStock.length} รายการ</strong> ณ วันที่ ${escapeHtml(formatDateTimeTH(new Date()))} (ส่งโดย ${escapeHtml(triggeredBy)})
        </p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#f1f5f9;text-align:left;color:#475569;">
              <th style="padding:10px 12px;">SKU</th>
              <th style="padding:10px 12px;">สินค้า</th>
              <th style="padding:10px 12px;text-align:right;">คงเหลือ</th>
              <th style="padding:10px 12px;text-align:right;">ขั้นต่ำ</th>
              <th style="padding:10px 12px;">สถานะ</th>
              <th style="padding:10px 12px;">ผู้จัดจำหน่าย</th>
            </tr>
          </thead>
          <tbody>
            ${renderRows(outOfStock, '#dc2626', 'หมดสต็อก')}
            ${renderRows(lowStock, '#d97706', 'ใกล้หมด')}
          </tbody>
        </table>
      </div>
    </div>
  </div>`;
}

export function buildDailySummaryEmailHtml(params: {
  companyName: string;
  products: Product[];
  todayMovements: StockMovement[];
  monthlyBudget: number;
  monthSpend: number;
  triggeredBy: string;
}): string {
  const { companyName, products, todayMovements, monthlyBudget, monthSpend, triggeredBy } = params;
  const activeProducts = products.filter((p) => p.isActive);
  const totalValue = activeProducts.reduce((sum, p) => sum + p.quantity * p.unitCost, 0);
  const outItems = activeProducts.filter((p) => getStockStatus(p) === 'out');
  const lowItems = activeProducts.filter((p) => getStockStatus(p) === 'low');
  const inCount = todayMovements.filter((m) => m.type === 'IN').reduce((s, m) => s + m.quantity, 0);
  const outCount = todayMovements.filter((m) => m.type === 'OUT').reduce((s, m) => s + m.quantity, 0);
  const inValue = todayMovements.filter((m) => m.type === 'IN').reduce((s, m) => s + m.totalValue, 0);
  const outValue = todayMovements.filter((m) => m.type === 'OUT').reduce((s, m) => s + m.totalValue, 0);
  const budgetPct = monthlyBudget > 0 ? ((monthSpend / monthlyBudget) * 100).toFixed(1) : '0.0';

  const attentionRows = [...outItems, ...lowItems]
    .slice(0, 15)
    .map((p) => {
      const status = getStockStatus(p);
      const color = status === 'out' ? '#dc2626' : '#d97706';
      return `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;">${escapeHtml(p.sku)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(p.name)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:600;color:${color};">${formatNumber(p.quantity)} / ${formatNumber(p.minStock)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:${color};">${getStockStatusLabel(status)}</td>
      </tr>`;
    })
    .join('');

  return `
  <div style="font-family:'IBM Plex Sans Thai',system-ui,-apple-system,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:740px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:22px 24px;">
        <div style="font-size:12px;color:#94a3b8;margin-bottom:4px;">${escapeHtml(companyName)} · Daily Executive Stock Report</div>
        <h2 style="margin:0;font-size:20px;font-weight:700;">รายงานสรุปยอดสินค้าคงคลังประจำวัน</h2>
        <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">ข้อมูล ณ ${escapeHtml(formatDateTimeTH(new Date()))} · จัดส่งโดย ${escapeHtml(triggeredBy)}</div>
      </div>
      <div style="padding:24px;">
        <table style="width:100%;border-collapse:separate;border-spacing:10px 0;margin-bottom:20px;">
          <tr>
            <td style="background:#f1f5f9;padding:14px;border-radius:8px;width:25%;">
              <div style="font-size:11px;color:#64748b;">มูลค่าสต็อกรวม</div>
              <div style="font-size:18px;font-weight:700;margin-top:4px;">${formatCurrencyTHB(totalValue)}</div>
            </td>
            <td style="background:#f1f5f9;padding:14px;border-radius:8px;width:25%;">
              <div style="font-size:11px;color:#64748b;">รายการทั้งหมด</div>
              <div style="font-size:18px;font-weight:700;margin-top:4px;">${formatNumber(activeProducts.length)} SKU</div>
            </td>
            <td style="background:#fef2f2;padding:14px;border-radius:8px;width:25%;">
              <div style="font-size:11px;color:#991b1b;">หมดสต็อก</div>
              <div style="font-size:18px;font-weight:700;color:#dc2626;margin-top:4px;">${outItems.length} รายการ</div>
            </td>
            <td style="background:#fffbeb;padding:14px;border-radius:8px;width:25%;">
              <div style="font-size:11px;color:#92400e;">ใกล้หมด</div>
              <div style="font-size:18px;font-weight:700;color:#d97706;margin-top:4px;">${lowItems.length} รายการ</div>
            </td>
          </tr>
        </table>

        <div style="border:1px solid #e2e8f0;border-radius:8px;padding:14px 16px;margin-bottom:20px;font-size:13px;">
          <div style="font-weight:600;margin-bottom:8px;">สรุปความเคลื่อนไหววันนี้ & งบประมาณเดือนนี้</div>
          <div style="color:#334155;line-height:1.8;">
            รับเข้าวันนี้: <strong>${formatNumber(inCount)} หน่วย</strong> (${formatCurrencyTHB(inValue)})<br />
            เบิกออกวันนี้: <strong>${formatNumber(outCount)} หน่วย</strong> (${formatCurrencyTHB(outValue)})<br />
            งบประมาณซื้อเข้าเดือนนี้: <strong>${formatCurrencyTHB(monthSpend)}</strong> / ${formatCurrencyTHB(monthlyBudget)} (${budgetPct}%)
          </div>
        </div>

        ${
          attentionRows
            ? `<div style="font-weight:600;font-size:14px;margin-bottom:8px;">รายการสินค้าที่ต้องเร่งดำเนินการสั่งซื้อ</div>
               <table style="width:100%;border-collapse:collapse;font-size:12px;">
                 <thead>
                   <tr style="background:#f1f5f9;text-align:left;color:#475569;">
                     <th style="padding:8px 10px;">SKU</th>
                     <th style="padding:8px 10px;">สินค้า</th>
                     <th style="padding:8px 10px;text-align:right;">คงเหลือ / ขั้นต่ำ</th>
                     <th style="padding:8px 10px;">สถานะ</th>
                   </tr>
                 </thead>
                 <tbody>${attentionRows}</tbody>
               </table>`
            : `<p style="color:#16a34a;font-size:13px;font-weight:600;">ทุกรายการสินค้าอยู่ในระดับสต็อกปกติ ไม่มีรายการใกล้หมดหรือหมดสต็อก</p>`
        }
      </div>
    </div>
  </div>`;
}

// ---- Google Sheets Sync API (Real REST calls using spreadsheets scope) ----
const REQUIRED_SHEETS = ['Inventory', 'Movements', 'KPI_Executive'];

export async function createStockSpreadsheet(params: {
  accessToken: string;
  companyName: string;
}): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  const { accessToken, companyName } = params;
  const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: `${companyName} — StockPulse Live Report`,
        locale: 'th_TH',
      },
      sheets: REQUIRED_SHEETS.map((title) => ({ properties: { title } })),
    }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new WorkspaceAuthError('สิทธิ์การเข้าถึง Google Sheets หมดอายุหรือไม่เพียงพอ กรุณากดเชื่อมต่อ Google อีกครั้ง', res.status);
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`สร้าง Google Sheet ไม่สำเร็จ (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as { spreadsheetId: string; spreadsheetUrl: string };
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl: data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
  };
}

async function ensureTabsExist(accessToken: string, spreadsheetId: string): Promise<void> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (metaRes.status === 401 || metaRes.status === 403) {
    throw new WorkspaceAuthError('สิทธิ์การเข้าถึง Google Sheets หมดอายุหรือไม่เพียงพอ กรุณากดเชื่อมต่อ Google อีกครั้ง', metaRes.status);
  }
  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`อ่านข้อมูลสเปรดชีตไม่สำเร็จ (${metaRes.status}): ${errText.slice(0, 160)}`);
  }

  const meta = (await metaRes.json()) as { sheets?: { properties?: { title?: string } }[] };
  const existingTitles = new Set((meta.sheets ?? []).map((s) => s.properties?.title).filter(Boolean));
  const missingTitles = REQUIRED_SHEETS.filter((name) => !existingTitles.has(name));

  if (missingTitles.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTitles.map((title) => ({ addSheet: { properties: { title } } })),
        }),
      },
    );
    if (!addRes.ok) {
      throw new Error(`ไม่สามารถสร้างแท็บชีตได้ (${addRes.status})`);
    }
  }
}

export async function syncDataToGoogleSheet(params: {
  accessToken: string;
  spreadsheetId: string;
  products: Product[];
  movements: StockMovement[];
  kpiRows: (string | number)[][];
}): Promise<void> {
  const { accessToken, spreadsheetId, products, movements, kpiRows } = params;

  await ensureTabsExist(accessToken, spreadsheetId);

  const inventoryValues: (string | number)[][] = [
    ['SKU', 'ชื่อสินค้า', 'หมวดหมู่', 'หน่วย', 'คงเหลือ', 'จุดสั่งซื้อขั้นต่ำ', 'สถานะ', 'ต้นทุนต่อหน่วย (บาท)', 'มูลค่ารวม (บาท)', 'ผู้จัดจำหน่าย', 'ตำแหน่งจัดเก็บ', 'อัปเดตล่าสุด'],
    ...products.map((p) => [
      p.sku,
      p.name,
      p.category,
      p.unit,
      p.quantity,
      p.minStock,
      getStockStatusLabel(getStockStatus(p)),
      p.unitCost,
      Number((p.quantity * p.unitCost).toFixed(2)),
      p.supplier,
      p.location,
      formatDateTimeTH(p.updatedAt ?? null),
    ]),
  ];

  const movementValues: (string | number)[][] = [
    ['วันเวลา', 'SKU', 'ชื่อสินค้า', 'หมวดหมู่', 'ประเภท', 'จำนวน', 'คงเหลือเดิม', 'คงเหลือใหม่', 'มูลค่า (บาท)', 'หมายเหตุ', 'ผู้บันทึก'],
    ...movements.map((m) => [
      formatDateTimeTH(m.createdAt ?? null),
      m.sku,
      m.productName,
      m.category,
      getMovementTypeLabel(m.type),
      m.quantity,
      m.previousQty,
      m.newQty,
      Number(m.totalValue.toFixed(2)),
      m.note,
      m.recordedByName,
    ]),
  ];

  const batchClearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: ['Inventory!A1:Z5000', 'Movements!A1:Z5000', 'KPI_Executive!A1:Z500'],
      }),
    },
  );
  if (batchClearRes.status === 401 || batchClearRes.status === 403) {
    throw new WorkspaceAuthError('สิทธิ์การเข้าถึง Google Sheets หมดอายุหรือไม่เพียงพอ กรุณากดเชื่อมต่อ Google อีกครั้ง', batchClearRes.status);
  }

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Inventory!A1', values: inventoryValues },
          { range: 'Movements!A1', values: movementValues },
          { range: 'KPI_Executive!A1', values: kpiRows },
        ],
      }),
    },
  );

  if (!updateRes.ok) {
    const errText = await updateRes.text();
    throw new Error(`ซิงก์ข้อมูลไปยัง Google Sheets ไม่สำเร็จ (${updateRes.status}): ${errText.slice(0, 180)}`);
  }
}
