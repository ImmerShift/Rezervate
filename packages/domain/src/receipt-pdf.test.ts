import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildReceiptPdf } from './receipt-pdf.ts';

describe('receipt PDF generator (4.4.2, 4.4.3, 4.4.6)', () => {
  test('renders a valid PDF in English with all required receipt fields (T-78)', () => {
    const bytes = buildReceiptPdf({
      language: 'en',
      hotelName: 'Sawah Villas Ubud',
      businessName: 'PT Sawah Bali',
      hotelAddress: 'Jl. Raya Ubud 12, Gianyar, Bali',
      receiptNumber: 'EXV-RCP-2027-00001',
      paymentDate: '2027-02-01',
      guestName: 'Ana Wijaya',
      bookingReference: 'EXV-2027-00001',
      stayLabel: '2027-03-12 to 2027-03-14 (Garden Villa)',
      paymentMethod: 'Xendit (Online)',
      amountReceivedIdr: 1_009_140,
      bookingTotalIdr: 3_363_800,
      balanceIdr: 2_354_660,
      balanceDueDate: '2027-02-26',
    });

    const text = new TextDecoder().decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'));
    assert.ok(text.trimEnd().endsWith('%%EOF'));
    for (const expected of [
      'PAYMENT RECEIPT',
      'Sawah Villas Ubud',
      'PT Sawah Bali',
      'Jl. Raya Ubud 12, Gianyar, Bali',
      'EXV-RCP-2027-00001',
      '2027-02-01',
      'Ana Wijaya',
      'EXV-2027-00001',
      '2027-03-12 to 2027-03-14',
      'Xendit',
      'Rp 1,009,140',
      'Rp 3,363,800',
      'Rp 2,354,660',
      '2027-02-26',
    ]) {
      assert.ok(text.includes(expected), `missing ${expected} in receipt PDF`);
    }
  });

  test('renders Indonesian labels when booking language is id (T-98)', () => {
    const bytes = buildReceiptPdf({
      language: 'id',
      hotelName: 'Sawah Villas Ubud',
      businessName: 'PT Sawah Bali',
      hotelAddress: 'Jl. Raya Ubud 12, Gianyar, Bali',
      receiptNumber: 'EXV-RCP-2027-00002',
      paymentDate: '2027-02-26',
      guestName: 'Budi Santoso',
      bookingReference: 'EXV-2027-00002',
      stayLabel: '2027-03-12 - 2027-03-14',
      paymentMethod: 'Online',
      amountReceivedIdr: 3_363_800,
      bookingTotalIdr: 3_363_800,
      balanceIdr: 0,
      balanceDueDate: null,
    });

    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes('KWITANSI PEMBAYARAN'));
    assert.ok(text.includes('Nomor kwitansi'));
    assert.ok(text.includes('Jumlah diterima'));
    assert.ok(text.includes('Lunas'));
  });
});
