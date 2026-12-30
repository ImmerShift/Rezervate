// Pure domain rules for email/WhatsApp messages: templates, field checks, quiet hours, retries, scrubbing and signatures (23.2 to 23.13).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { addDays } from './dates.ts';
import { scrubCardNumbers } from './folio.ts';
import { hotelLocalClock } from './payment.ts';

export const MESSAGE_STATUSES = ['queued', 'held', 'sent', 'delivered', 'read', 'failed'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const MESSAGE_CHANNELS = ['email', 'whatsapp'] as const;
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number];

/** 23.2.4 (T-401): Retry after 1, 5, 30 and 120 minutes (5 total attempts including initial send). */
export const MESSAGE_RETRY_DELAYS_MINUTES = [1, 5, 30, 120] as const;
export const MAX_MESSAGE_ATTEMPTS = MESSAGE_RETRY_DELAYS_MINUTES.length + 1;

/** 23.5.7 & 23.5.8 (T-406): Quiet hours 22:00 to 07:00 hotel time; held messages release at 07:05. */
export const MESSAGE_QUIET_START_HOUR = 22;
export const MESSAGE_QUIET_END_HOUR = 7;
export const MESSAGE_QUIET_RELEASE_MINUTE = 5;

/** 23.9.3 (T-408): Delete message records older than 24 months; clear payload after 30 days. */
export const MESSAGE_RETENTION_MONTHS = 24;
export const MESSAGE_PAYLOAD_RETENTION_DAYS = 30;

/** 23.13.2 (T-414): Minimum 128 bits (16 bytes) of randomness for stop links and webhook tokens. */
export const MIN_SECRET_TOKEN_BITS = 128;

export interface MessageDefinition {
  code: string;
  name: string;
  channels: readonly MessageChannel[];
  allowedFields: readonly string[];
  requiredFields: readonly string[];
  isAutomatic: boolean;
  defaultSendTime: string | null;
  defaultRespectQuietHours: boolean;
  isMarketing: boolean;
  standard: {
    en: { subject: string; body: string };
    id: { subject: string; body: string };
  };
}

export const MESSAGE_CATALOG: Record<string, MessageDefinition> = {
  M01: {
    code: 'M01',
    name: 'Booking confirmed',
    channels: ['email', 'whatsapp'],
    allowedFields: [
      'hotel_name',
      'guest_name',
      'booking_number',
      'arrival_date',
      'departure_date',
      'total_amount',
      'amount_paid',
      'balance_due',
      'receipt_number',
      'booking_link',
    ],
    requiredFields: ['booking_number'],
    isAutomatic: false,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Booking confirmed: {booking_number}',
        body: 'Hi {guest_name},\n\nYour booking {booking_number} at {hotel_name} is confirmed for {arrival_date} to {departure_date}.\nPaid: {amount_paid} (Receipt {receipt_number}).\nTotal: {total_amount}. Balance: {balance_due}.\nManage your booking: {booking_link}',
      },
      id: {
        subject: 'Reservasi dikonfirmasi: {booking_number}',
        body: 'Halo {guest_name},\n\nReservasi Anda {booking_number} di {hotel_name} telah dikonfirmasi untuk {arrival_date} sampai {departure_date}.\nDibayar: {amount_paid} (Kwitansi {receipt_number}).\nTotal: {total_amount}. Sisa tagihan: {balance_due}.\nKelola reservasi Anda: {booking_link}',
      },
    },
  },
  M02: {
    code: 'M02',
    name: 'Payment link',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'amount_due', 'hold_until', 'payment_link'],
    requiredFields: ['booking_number', 'payment_link'],
    isAutomatic: false,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Payment link for booking {booking_number}',
        body: 'Hi {guest_name},\n\nComplete your payment of {amount_due} for booking {booking_number} at {hotel_name} before {hold_until}:\n{payment_link}',
      },
      id: {
        subject: 'Tautan pembayaran untuk reservasi {booking_number}',
        body: 'Halo {guest_name},\n\nSelesaikan pembayaran sebesar {amount_due} untuk reservasi {booking_number} di {hotel_name} sebelum {hold_until}:\n{payment_link}',
      },
    },
  },
  M03: {
    code: 'M03',
    name: 'Payment received',
    channels: ['email', 'whatsapp'],
    allowedFields: [
      'hotel_name',
      'guest_name',
      'booking_number',
      'amount_paid',
      'receipt_number',
      'balance_due',
      'booking_link',
    ],
    requiredFields: ['booking_number', 'receipt_number', 'amount_paid'],
    isAutomatic: false,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Payment received for booking {booking_number}',
        body: 'Hi {guest_name},\n\nWe received {amount_paid} for booking {booking_number} at {hotel_name}.\nReceipt number: {receipt_number}\nBalance remaining: {balance_due}.\nView your booking: {booking_link}',
      },
      id: {
        subject: 'Pembayaran diterima untuk reservasi {booking_number}',
        body: 'Halo {guest_name},\n\nKami telah menerima pembayaran sebesar {amount_paid} untuk reservasi {booking_number} di {hotel_name}.\nNomor kwitansi: {receipt_number}\nSisa tagihan: {balance_due}.\nLihat reservasi Anda: {booking_link}',
      },
    },
  },
  M04: {
    code: 'M04',
    name: 'Booking cancelled',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'arrival_date', 'departure_date', 'refund_amount'],
    requiredFields: ['booking_number'],
    isAutomatic: false,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Booking cancelled: {booking_number}',
        body: 'Hi {guest_name},\n\nYour booking {booking_number} at {hotel_name} ({arrival_date} to {departure_date}) has been cancelled.\nRefund amount: {refund_amount}.',
      },
      id: {
        subject: 'Reservasi dibatalkan: {booking_number}',
        body: 'Halo {guest_name},\n\nReservasi Anda {booking_number} di {hotel_name} ({arrival_date} sampai {departure_date}) telah dibatalkan.\nJumlah pengembalian: {refund_amount}.',
      },
    },
  },
  M05: {
    code: 'M05',
    name: 'Refund sent',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'refund_amount', 'refund_date', 'bank_reference'],
    requiredFields: ['booking_number', 'refund_amount'],
    isAutomatic: false,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Refund sent for booking {booking_number}',
        body: 'Hi {guest_name},\n\n{hotel_name} sent a refund of {refund_amount} on {refund_date} for booking {booking_number}.\nBank reference: {bank_reference}.',
      },
      id: {
        subject: 'Pengembalian dana dikirim untuk reservasi {booking_number}',
        body: 'Halo {guest_name},\n\n{hotel_name} telah mengirim pengembalian dana sebesar {refund_amount} pada {refund_date} untuk reservasi {booking_number}.\nReferensi bank: {bank_reference}.',
      },
    },
  },
  M06: {
    code: 'M06',
    name: 'Request answer',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'staff_answer', 'booking_link'],
    requiredFields: ['booking_number', 'staff_answer'],
    isAutomatic: false,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Update on your request for booking {booking_number}',
        body: 'Hi {guest_name},\n\n{hotel_name} replied to your request for booking {booking_number}:\n{staff_answer}\n\nView your booking: {booking_link}',
      },
      id: {
        subject: 'Jawaban untuk permintaan reservasi {booking_number}',
        body: 'Halo {guest_name},\n\n{hotel_name} menjawab permintaan Anda untuk reservasi {booking_number}:\n{staff_answer}\n\nLihat reservasi Anda: {booking_link}',
      },
    },
  },
  M15: {
    code: 'M15',
    name: 'Balance reminder',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'balance_due', 'due_date', 'booking_link'],
    requiredFields: ['booking_number', 'balance_due', 'due_date'],
    isAutomatic: true,
    defaultSendTime: '09:00',
    defaultRespectQuietHours: true,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Balance reminder for booking {booking_number}',
        body: 'Hi {guest_name},\n\nYour balance of {balance_due} for booking {booking_number} at {hotel_name} is due on {due_date}.\nPay online: {booking_link}',
      },
      id: {
        subject: 'Pengingat pelunasan untuk reservasi {booking_number}',
        body: 'Halo {guest_name},\n\nSisa tagihan sebesar {balance_due} untuk reservasi {booking_number} di {hotel_name} jatuh tempo pada {due_date}.\nBayar online: {booking_link}',
      },
    },
  },
  M16: {
    code: 'M16',
    name: 'Check-in invitation',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'arrival_date', 'booking_link'],
    requiredFields: ['booking_number', 'arrival_date'],
    isAutomatic: true,
    defaultSendTime: '09:00',
    defaultRespectQuietHours: true,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Check-in details for booking {booking_number}',
        body: 'Hi {guest_name},\n\nWe look forward to welcoming you to {hotel_name} on {arrival_date} for booking {booking_number}.\nOpen your booking: {booking_link}',
      },
      id: {
        subject: 'Persiapan check-in untuk reservasi {booking_number}',
        body: 'Halo {guest_name},\n\nKami menantikan kedatangan Anda di {hotel_name} pada {arrival_date} untuk reservasi {booking_number}.\nBuka reservasi Anda: {booking_link}',
      },
    },
  },
  M25: {
    code: 'M25',
    name: 'Welcome after check-in',
    channels: ['whatsapp', 'email'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'guide_link'],
    requiredFields: ['hotel_name'],
    isAutomatic: true,
    defaultSendTime: null,
    defaultRespectQuietHours: false,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Welcome to {hotel_name}',
        body: 'Welcome {guest_name},\n\nWe hope you enjoy your stay at {hotel_name} (booking {booking_number}).\nGuest guide: {guide_link}',
      },
      id: {
        subject: 'Selamat datang di {hotel_name}',
        body: 'Selamat datang {guest_name},\n\nSemoga Anda menikmati masa inap di {hotel_name} (reservasi {booking_number}).\nPanduan tamu: {guide_link}',
      },
    },
  },
  M26: {
    code: 'M26',
    name: 'Bill before departure',
    channels: ['email', 'whatsapp'],
    allowedFields: [
      'hotel_name',
      'guest_name',
      'booking_number',
      'departure_date',
      'check_out_time',
      'balance_due',
      'booking_link',
    ],
    requiredFields: ['booking_number', 'departure_date', 'balance_due'],
    isAutomatic: true,
    defaultSendTime: '19:00',
    defaultRespectQuietHours: true,
    isMarketing: false,
    standard: {
      en: {
        subject: 'Your bill before departure: {booking_number}',
        body: 'Hi {guest_name},\n\nYour departure from {hotel_name} is on {departure_date} by {check_out_time} (booking {booking_number}).\nCurrent balance: {balance_due}.\nReview your bill: {booking_link}',
      },
      id: {
        subject: 'Tagihan Anda sebelum keberangkatan: {booking_number}',
        body: 'Halo {guest_name},\n\nKeberangkatan Anda dari {hotel_name} dijadwalkan pada {departure_date} sebelum pukul {check_out_time} (reservasi {booking_number}).\nSisa tagihan saat ini: {balance_due}.\nLihat tagihan Anda: {booking_link}',
      },
    },
  },
  M27: {
    code: 'M27',
    name: 'Review request',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'booking_number', 'review_link'],
    requiredFields: ['hotel_name'],
    isAutomatic: true,
    defaultSendTime: '11:00',
    defaultRespectQuietHours: true,
    isMarketing: false,
    standard: {
      en: {
        subject: 'How was your stay at {hotel_name}?',
        body: 'Hi {guest_name},\n\nThank you for staying at {hotel_name} (booking {booking_number}). Share your thoughts:\n{review_link}',
      },
      id: {
        subject: 'Bagaimana pengalaman menginap Anda di {hotel_name}?',
        body: 'Halo {guest_name},\n\nTerima kasih telah menginap di {hotel_name} (reservasi {booking_number}). Bagikan ulasan Anda:\n{review_link}',
      },
    },
  },
  M50: {
    code: 'M50',
    name: 'Special offer',
    channels: ['email', 'whatsapp'],
    allowedFields: ['hotel_name', 'guest_name', 'offer_text', 'offer_link', 'stop_link'],
    requiredFields: ['stop_link'],
    isAutomatic: true,
    defaultSendTime: '10:00',
    defaultRespectQuietHours: true,
    isMarketing: true,
    standard: {
      en: {
        subject: 'A special offer from {hotel_name}',
        body: 'Hi {guest_name},\n\n{offer_text}\nBook directly: {offer_link}\n\nStop marketing messages: {stop_link}',
      },
      id: {
        subject: 'Penawaran khusus dari {hotel_name}',
        body: 'Halo {guest_name},\n\n{offer_text}\nPesan langsung: {offer_link}\n\nBerhenti menerima pesan promosi: {stop_link}',
      },
    },
  },
};

export const CONFIGURABLE_MESSAGE_CODES = Object.keys(MESSAGE_CATALOG) as readonly string[];

export function sampleMessageFields(language: 'en' | 'id', hotelName = 'Sawah Villas Ubud'): Record<string, string> {
  const isId = language === 'id';
  return {
    hotel_name: hotelName,
    guest_name: 'Ana Wijaya',
    booking_number: 'EXV-2027-00001',
    arrival_date: isId ? '12 Maret 2027' : '12 March 2027',
    departure_date: isId ? '14 Maret 2027' : '14 March 2027',
    check_out_time: '11:00',
    total_amount: formatMessageRupiah(3_363_800, language),
    amount_paid: formatMessageRupiah(1_009_140, language),
    amount_due: formatMessageRupiah(1_009_140, language),
    balance_due: formatMessageRupiah(2_354_660, language),
    due_date: isId ? '26 Februari 2027' : '26 February 2027',
    hold_until: isId ? '1 Februari 2027 10:45' : '1 February 2027 10:45',
    receipt_number: 'EXV-RCP-2027-00001',
    refund_amount: formatMessageRupiah(500_000, language),
    refund_date: isId ? '15 Februari 2027' : '15 February 2027',
    bank_reference: 'BCA-20270215-001',
    staff_answer: isId
      ? 'Kami belum dapat mengubah tanggal tersebut karena kamar penuh.'
      : 'We cannot move your stay to those dates because the room is full.',
    booking_link: 'https://sample.rezervate.com/booking/result?token=example',
    payment_link: 'https://checkout.example/pay/example',
    guide_link: 'https://sample.rezervate.com/guide/example',
    review_link: 'https://sample.rezervate.com/review/example',
    offer_text: isId ? 'Nikmati potongan 15% untuk kunjungan berikutnya.' : 'Enjoy 15% off your next direct stay.',
    offer_link: 'https://sample.rezervate.com/?voucher=RETURN15',
    stop_link: 'https://sample.rezervate.com/messages/stop/example-token',
  };
}

/** Extracts all {field_name} tokens used in a template string. */
export function extractTemplateFields(text: string): string[] {
  const found = new Set<string>();
  const pattern = /\{([^{}\s]+)\}/g;
  for (const match of text.matchAll(pattern)) {
    if (match[1]) found.add(match[1]);
  }
  return [...found];
}

export type TemplateValidation =
  { ok: true } | { ok: false; code: 'FIELD_UNKNOWN' | 'FIELD_REQUIRED'; fields: string[] };

/**
 * Validates that a custom template uses ONLY listed fields and keeps every required field (23.3.4, 23.4.2, T-403, T-404).
 */
export function validateTemplateText(
  code: string,
  subject: string | null | undefined,
  body: string,
): TemplateValidation {
  const def = MESSAGE_CATALOG[code];
  if (!def) return { ok: false, code: 'FIELD_UNKNOWN', fields: [code] };

  const combined = `${subject ?? ''}\n${body}`;
  const used = extractTemplateFields(combined);
  const allowed = new Set(def.allowedFields);
  const unknown = used.filter((field) => !allowed.has(field));
  if (unknown.length > 0) return { ok: false, code: 'FIELD_UNKNOWN', fields: unknown };

  const usedSet = new Set(used);
  const missing = def.requiredFields.filter((field) => !usedSet.has(field));
  if (missing.length > 0) return { ok: false, code: 'FIELD_REQUIRED', fields: missing };

  return { ok: true };
}

/**
 * Replaces each {field} placeholder strictly ONE TIME in a single pass (23.3.4).
 * Values that themselves contain "{...}" are never expanded a second time.
 */
export function renderTemplateOnce(template: string, fields: Record<string, string | undefined>): string {
  return template.replace(/\{([a-z0-9_]+)\}/g, (whole, key: string) => {
    const val = fields[key];
    return val === undefined ? whole : val;
  });
}

// 23.3.5 (T-403): Strip passwords, payment card numbers, identity document numbers and base64 ID photos from outbound messages.
const PASSWORD_LINE = /\b(password|kata\s*sandi|passcode|pin)\s*[:=]\s*\S+/gi;
const ID_NUMBER_PATTERN = /\b(nik|ktp|passport|paspor|id\s*number|no\.?\s*identitas)\s*[:=#-]?\s*[A-Z0-9-]{6,20}\b/gi;
const DATA_IMAGE_PATTERN = /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{16,}/gi;

export function scrubSensitiveMessageContent(text: string): string {
  return scrubCardNumbers(text)
    .replace(PASSWORD_LINE, '$1: [REDACTED]')
    .replace(ID_NUMBER_PATTERN, '$1: [ID REDACTED]')
    .replace(DATA_IMAGE_PATTERN, '[PHOTO REDACTED]');
}

/** 23.3.7 (T-402): Formats whole-rupiah amounts with "Rp". */
export function formatMessageRupiah(amountIdr: number, language: 'en' | 'id' = 'en'): string {
  const sign = amountIdr < 0 ? '-' : '';
  const sep = language === 'id' ? '.' : ',';
  const grouped = Math.abs(Math.round(amountIdr))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return `${sign}Rp ${grouped}`;
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

/**
 * 23.3.8 (T-402): Formats a YYYY-MM-DD date or timestamp as day, full month name and year in hotel time.
 * Example: "12 March 2027" (en) or "12 Maret 2027" (id).
 */
export function formatMessageDate(dateOrIso: string | Date, language: 'en' | 'id', timeZone: string): string {
  let ymd: string;
  if (typeof dateOrIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOrIso)) {
    ymd = dateOrIso;
  } else {
    const dt = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
    ymd = hotelLocalClock(timeZone, dt).date;
  }
  const [yearStr, monthStr, dayStr] = ymd.split('-');
  const day = Number(dayStr);
  const monthIdx = Number(monthStr) - 1;
  const monthName = (language === 'id' ? MONTHS_ID : MONTHS_EN)[monthIdx] ?? monthStr;
  return `${day} ${monthName} ${yearStr}`;
}

/** 23.2.4 (T-401): Computes next retry timestamp after `attemptsDone` failures, or null after the 5th try. */
export function nextMessageRetryAt(attemptsDone: number, now: Date): Date | null {
  const delayMin = MESSAGE_RETRY_DELAYS_MINUTES[attemptsDone - 1];
  if (delayMin === undefined) return null;
  return new Date(now.getTime() + delayMin * 60 * 1000);
}

/** Converts a local hotel wall-clock time (YYYY-MM-DD HH:MM) in `timeZone` to a UTC Date. */
export function wallClockToUtc(date: string, hour: number, minute: number, timeZone: string): Date {
  // Start with UTC guess of the same digits, then correct by the timezone's local offset at that instant.
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const guessMs = Date.parse(`${date}T${hh}:${mm}:00Z`);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(guessMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const localAsUtcMs = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
    get('second'),
  );
  const offsetMs = localAsUtcMs - guessMs;
  return new Date(guessMs - offsetMs);
}

/**
 * 23.5.7 & 23.5.8 (T-406): Holds non-guest-triggered messages between 22:00 and 07:00 hotel time until 07:05.
 */
export function nextAllowedSendTime(
  timeZone: string,
  now: Date,
  respectQuietHours: boolean,
): { held: boolean; sendAt: Date } {
  if (!respectQuietHours) return { held: false, sendAt: now };
  const clock = hotelLocalClock(timeZone, now);
  if (clock.hour >= MESSAGE_QUIET_END_HOUR && clock.hour < MESSAGE_QUIET_START_HOUR) {
    return { held: false, sendAt: now };
  }
  const targetDate = clock.hour >= MESSAGE_QUIET_START_HOUR ? addDays(clock.date, 1) : clock.date;
  return {
    held: true,
    sendAt: wallClockToUtc(targetDate, MESSAGE_QUIET_END_HOUR, MESSAGE_QUIET_RELEASE_MINUTE, timeZone),
  };
}

/** Computes the 24-month message log retention cutoff date (23.9.3, T-408). */
export function messageRetentionCutoff(now: Date): Date {
  const cutoff = new Date(now.getTime());
  cutoff.setUTCMonth(cutoff.getUTCMonth() - MESSAGE_RETENTION_MONTHS);
  return cutoff;
}

const STATUS_RANK: Record<MessageStatus, number> = {
  queued: 0,
  held: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
};

/** Prevents stale provider status callbacks from downgrading a message (e.g., read -> delivered). */
export function resolveNextMessageStatus(current: MessageStatus, incoming: MessageStatus): MessageStatus {
  if (incoming === 'failed') return current === 'delivered' || current === 'read' ? current : 'failed';
  return STATUS_RANK[incoming] >= STATUS_RANK[current] ? incoming : current;
}

/** Signs a message status webhook payload with HMAC-SHA256 (F08, 23.2.11). */
export function signMessageWebhookPayload(secret: string, rawBody: string): string {
  return `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}

/** Constant-time verification of a provider status webhook signature (23.2.12, T-409). */
export function verifyMessageWebhookSignature(
  secret: string,
  rawBody: string,
  signatureHeader: string | undefined,
): boolean {
  if (!secret || !signatureHeader) return false;
  const cleaned = signatureHeader
    .trim()
    .replace(/^sha256=/i, '')
    .toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(cleaned)) return false;
  const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqual(Buffer.from(cleaned, 'hex'), Buffer.from(expectedHex, 'hex'));
}

/** Verifies a base64url or hex token carries at least 128 bits of entropy (23.13.2, T-414). */
export function tokenEntropyBits(token: string): number {
  const trimmed = token.trim();
  if (/^[0-9a-f]+$/i.test(trimmed)) return trimmed.length * 4;
  // Base64url: 6 bits per character.
  return Math.floor(trimmed.length * 6);
}
