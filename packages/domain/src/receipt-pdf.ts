// Pure zero-dependency PDF 1.4 receipt builder (4.4.1 to 4.4.6, T-78, T-98).
// Uses built-in Type1 Helvetica fonts (WinAnsi encoding covers English and Indonesian cleanly).

export interface ReceiptPdfInput {
  language: 'en' | 'id';
  hotelName: string;
  businessName: string;
  hotelAddress: string;
  receiptNumber: string;
  paymentDate: string;
  guestName: string;
  bookingReference: string;
  stayLabel: string;
  paymentMethod: string;
  amountReceivedIdr: number;
  bookingTotalIdr: number;
  balanceIdr: number;
  balanceDueDate: string | null;
}

const LABELS = {
  en: {
    title: 'PAYMENT RECEIPT',
    receiptNumber: 'Receipt number',
    date: 'Payment date',
    hotel: 'Hotel',
    business: 'Business',
    address: 'Address',
    bookingDetails: 'Booking details',
    guest: 'Guest name',
    bookingNumber: 'Booking number',
    stay: 'Stay',
    paymentMethod: 'Payment method',
    paymentSummary: 'Payment summary',
    amountReceived: 'Amount received',
    bookingTotal: 'Booking total',
    balance: 'Balance remaining',
    dueDate: 'Balance due date',
    paidInFull: 'Paid in full',
    footer: 'Official payment receipt. Receipt numbers and amounts cannot be altered.',
  },
  id: {
    title: 'KWITANSI PEMBAYARAN',
    receiptNumber: 'Nomor kwitansi',
    date: 'Tanggal pembayaran',
    hotel: 'Nama hotel',
    business: 'Nama usaha',
    address: 'Alamat',
    bookingDetails: 'Detail reservasi',
    guest: 'Nama tamu',
    bookingNumber: 'Nomor reservasi',
    stay: 'Masa inap',
    paymentMethod: 'Metode pembayaran',
    paymentSummary: 'Ringkasan pembayaran',
    amountReceived: 'Jumlah diterima',
    bookingTotal: 'Total reservasi',
    balance: 'Sisa tagihan',
    dueDate: 'Jatuh tempo pelunasan',
    paidInFull: 'Lunas',
    footer: 'Kwitansi pembayaran resmi. Nomor dan jumlah kwitansi tidak dapat diubah.',
  },
} as const;

function formatIdr(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const digits = Math.abs(Math.round(amount)).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}Rp ${grouped}`;
}

/** Sanitizes text into printable WinAnsi/ASCII bytes and escapes PDF string literals. */
function pdfLiteral(text: string): string {
  const safe = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const escaped = safe.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  return `(${escaped})`;
}

/** Wraps long single-line values so address or room names never clip off the A4 page. */
function wrapText(text: string, maxChars: number): string[] {
  const cleaned = text.trim();
  if (!cleaned) return ['-'];
  const words = cleaned.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Builds a valid, self-contained single-page A4 PDF receipt buffer. */
export function buildReceiptPdf(input: ReceiptPdfInput): Uint8Array {
  const t = LABELS[input.language === 'id' ? 'id' : 'en'];
  const ops: string[] = [];

  const drawText = (x: number, y: number, font: 'F1' | 'F2', size: number, text: string) => {
    ops.push(`BT /${font} ${size} Tf ${x} ${y} Td ${pdfLiteral(text)} Tj ET`);
  };
  const drawRule = (y: number) => {
    ops.push(`0.85 w 50 ${y} m 545 ${y} l S`);
  };

  let y = 785;
  // Header: Hotel & Business details (4.4.2).
  drawText(50, y, 'F2', 18, t.title);
  y -= 26;
  drawText(50, y, 'F2', 13, input.hotelName);
  y -= 16;
  drawText(50, y, 'F1', 10, `${t.business}: ${input.businessName}`);
  y -= 14;
  for (const addrLine of wrapText(`${t.address}: ${input.hotelAddress || '-'}`, 82)) {
    drawText(50, y, 'F1', 10, addrLine);
    y -= 14;
  }

  y -= 6;
  drawRule(y);
  y -= 22;

  // Receipt number & payment date (4.4.2, 4.4.4).
  drawText(50, y, 'F2', 11, `${t.receiptNumber}:`);
  drawText(210, y, 'F2', 11, input.receiptNumber);
  y -= 18;
  drawText(50, y, 'F1', 10, `${t.date}:`);
  drawText(210, y, 'F1', 10, input.paymentDate);
  y -= 24;

  // Booking details (4.4.2).
  drawText(50, y, 'F2', 12, t.bookingDetails);
  y -= 18;
  const details: [string, string][] = [
    [t.guest, input.guestName],
    [t.bookingNumber, input.bookingReference],
    [t.stay, input.stayLabel],
    [t.paymentMethod, input.paymentMethod],
  ];
  for (const [label, value] of details) {
    drawText(50, y, 'F1', 10, `${label}:`);
    const wrapped = wrapText(value, 58);
    for (const line of wrapped) {
      drawText(210, y, 'F1', 10, line);
      y -= 15;
    }
  }

  y -= 8;
  drawRule(y);
  y -= 22;

  // Payment summary & totals (4.4.3).
  drawText(50, y, 'F2', 12, t.paymentSummary);
  y -= 20;
  const summaryRows: [string, string, boolean][] = [
    [t.amountReceived, formatIdr(input.amountReceivedIdr), true],
    [t.bookingTotal, formatIdr(input.bookingTotalIdr), false],
    [t.balance, formatIdr(input.balanceIdr), true],
    [t.dueDate, input.balanceIdr > 0 && input.balanceDueDate ? input.balanceDueDate : t.paidInFull, false],
  ];
  for (const [label, value, bold] of summaryRows) {
    const font = bold ? 'F2' : 'F1';
    drawText(50, y, font, 11, `${label}:`);
    drawText(210, y, font, 11, value);
    y -= 18;
  }

  y -= 12;
  drawRule(y);
  y -= 20;
  drawText(50, y, 'F1', 9, t.footer);

  const streamContent = `${ops.join('\n')}\n`;
  const encoder = new TextEncoder();
  const streamBytes = encoder.encode(streamContent);

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [];
  let cursor = encoder.encode(header).length;
  const parts: string[] = [header];

  for (const obj of objects) {
    offsets.push(cursor);
    parts.push(obj);
    cursor += encoder.encode(obj).length;
  }

  const xrefOffset = cursor;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, '0000000000 65535 f \n'];
  for (const offset of offsets) {
    xrefLines.push(`${String(offset).padStart(10, '0')} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  parts.push(xrefLines.join(''), trailer);

  return encoder.encode(parts.join(''));
}
