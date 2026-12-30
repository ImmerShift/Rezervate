'use client';

// Staff booking bill screen: part tabs (All/A/B/C), line list, totals, Add charge with live preview, Reverse and Move (11.1, C12 to C15, T-228, T-229, T-238).
import {
  BILL_CHARGE_CATEGORIES,
  BILL_PARTS,
  type BillChargeCategory,
  type BillPart,
  MAX_CHARGE_QUANTITY,
  previewExtraCharge,
  type TaxRules,
} from '@rezervate/domain';
import { fill, formatRupiah, messages, toLanguage } from '@rezervate/i18n';
import {
  Button,
  Card,
  Dialog,
  Empty,
  Failed,
  Loading,
  Note,
  SelectField,
  StatusLabel,
  Tabs,
  TextAreaField,
  TextField,
} from '@rezervate/ui';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMe } from '../staff/staff-shell.tsx';
import { BookingMessagesCard } from './booking-messages.tsx';
import { BookingRequestsCard } from './booking-requests.tsx';

interface BillLine {
  id: number;
  business_date: string;
  line_type: string;
  category: string;
  description: string;
  part: BillPart;
  amount_idr: number;
  receipt_number: string | null;
  reverses_line_id: number | null;
  is_reversed: boolean;
  reason: string | null;
  created_at: string;
}

interface PartTotals {
  charges_idr: number;
  payments_idr: number;
  balance_idr: number;
}

interface BillData {
  booking: {
    id: number;
    reference: string;
    status: string;
    hotel_name: string;
    guest_name: string;
    check_in: string | null;
    check_out: string | null;
    tax_rules: {
      service_charge_hundredths: number;
      tax_hundredths: number;
      mode: 'added' | 'included';
      tax_on_service: boolean;
    };
  };
  lines: BillLine[];
  totals: {
    all: PartTotals;
    A: PartTotals;
    B: PartTotals;
    C: PartTotals;
  };
  links: {
    id: number;
    invoice_number: string;
    amount_idr: number;
    status: string;
    expires_at: string | null;
  }[];
  can_reverse: boolean;
}

function newKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `chg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function BookingBill({ bookingId }: { bookingId: number }) {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const t = words.bills;

  const [bill, setBill] = useState<BillData | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');

  // Add charge modal state (C13, T-238).
  const [chargeOpen, setChargeOpen] = useState(false);
  const [category, setCategory] = useState<BillChargeCategory>('drink');
  const [amountText, setAmountText] = useState('');
  const [quantityText, setQuantityText] = useState('1');
  const [note, setNote] = useState('');
  const [part, setPart] = useState<BillPart>('B');
  const [noTax, setNoTax] = useState(false);
  const [chargeReason, setChargeReason] = useState('');
  const [chargeError, setChargeError] = useState<string | null>(null);
  const [savingCharge, setSavingCharge] = useState(false);
  const idempotencyKeyRef = useRef<string>(newKey());

  // Reverse modal state (C14, T-228).
  const [reverseTarget, setReverseTarget] = useState<BillLine | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseError, setReverseError] = useState<string | null>(null);
  const [reversing, setReversing] = useState(false);

  // Move modal state (C15).
  const [moveTarget, setMoveTarget] = useState<BillLine | null>(null);
  const [movePart, setMovePart] = useState<BillPart>('A');
  const [moveError, setMoveError] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/bill`, { cache: 'no-store' });
      if (!res.ok) {
        setPhase('error');
        return;
      }
      setBill((await res.json()) as BillData);
      setPhase('ready');
    } catch {
      setPhase('error');
    }
  }, [bookingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const taxRules: TaxRules = useMemo(() => {
    const r = bill?.booking.tax_rules;
    return {
      serviceCharge: r?.service_charge_hundredths ?? 0,
      tax: r?.tax_hundredths ?? 0,
      mode: r?.mode ?? 'added',
      taxOnService: r?.tax_on_service ?? true,
    };
  }, [bill]);

  const parsedAmount = Number.parseInt(amountText.replace(/[^\d-]/g, ''), 10);
  const parsedQty = Number.parseInt(quantityText.replace(/[^\d-]/g, ''), 10);

  const chargePreview = useMemo(() => {
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) return null;
    if (!Number.isSafeInteger(parsedQty) || parsedQty < 1 || parsedQty > MAX_CHARGE_QUANTITY) return null;
    try {
      return previewExtraCharge({ amountIdr: parsedAmount, quantity: parsedQty, hotelTax: taxRules, noTax });
    } catch {
      return null;
    }
  }, [parsedAmount, parsedQty, taxRules, noTax]);

  function openAddCharge() {
    idempotencyKeyRef.current = newKey();
    setCategory('drink');
    setAmountText('');
    setQuantityText('1');
    setNote('');
    setPart('B');
    setNoTax(false);
    setChargeReason('');
    setChargeError(null);
    setChargeOpen(true);
  }

  async function onSubmitCharge() {
    if (savingCharge) return;
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) {
      setChargeError(t.faultAmount);
      return;
    }
    if (!Number.isSafeInteger(parsedQty) || parsedQty < 1 || parsedQty > MAX_CHARGE_QUANTITY) {
      setChargeError(t.faultQuantity);
      return;
    }
    if (!note.trim() || note.trim().length > 255) {
      setChargeError(t.faultNote);
      return;
    }
    if (noTax && chargeReason.trim().length < 3) {
      setChargeError(t.faultReason);
      return;
    }

    setSavingCharge(true);
    setChargeError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}/bill/charges`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          category,
          amount_idr: parsedAmount,
          quantity: parsedQty,
          note: note.trim(),
          part,
          no_tax: noTax,
          ...(chargeReason.trim() ? { reason: chargeReason.trim() } : {}),
        }),
      });
      if (res.ok) {
        setChargeOpen(false);
        await load();
        return;
      }
      const err = (await res.json().catch(() => null)) as { code?: string } | null;
      if (err?.code === 'FORBIDDEN') setChargeError(t.errorForbidden);
      else if (err?.code === 'STATE_NOT_ALLOWED') setChargeError(t.errorState);
      else setChargeError(t.errorSave);
    } catch {
      setChargeError(t.errorSave);
    } finally {
      setSavingCharge(false);
    }
  }

  async function onSubmitReverse() {
    if (!reverseTarget || reversing) return;
    if (reverseReason.trim().length < 3) {
      setReverseError(t.faultReason);
      return;
    }
    setReversing(true);
    setReverseError(null);
    try {
      const res = await fetch(`/api/admin/bill-lines/${reverseTarget.id}/reverse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: reverseReason.trim() }),
      });
      if (res.ok) {
        setReverseTarget(null);
        setReverseReason('');
        await load();
        return;
      }
      const err = (await res.json().catch(() => null)) as { code?: string } | null;
      if (err?.code === 'FORBIDDEN') setReverseError(t.errorForbidden);
      else if (err?.code === 'STATE_NOT_ALLOWED') setReverseError(t.errorState);
      else setReverseError(t.errorSave);
    } catch {
      setReverseError(t.errorSave);
    } finally {
      setReversing(false);
    }
  }

  async function onSubmitMove() {
    if (!moveTarget || moving) return;
    setMoving(true);
    setMoveError(null);
    try {
      const res = await fetch(`/api/admin/bill-lines/${moveTarget.id}/move`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ part: movePart }),
      });
      if (res.ok) {
        setMoveTarget(null);
        await load();
        return;
      }
      const err = (await res.json().catch(() => null)) as { code?: string } | null;
      if (err?.code === 'FORBIDDEN') setMoveError(t.errorForbidden);
      else if (err?.code === 'STATE_NOT_ALLOWED') setMoveError(t.errorState);
      else setMoveError(t.errorSave);
    } catch {
      setMoveError(t.errorSave);
    } finally {
      setMoving(false);
    }
  }

  if (phase === 'loading') return <Loading words={words.states} onRetry={() => void load()} />;
  if (phase === 'error' || !bill) return <Failed words={words.states} onRetry={() => void load()} />;

  const renderPartView = (key: 'all' | BillPart) => {
    const partTotals = bill.totals[key];
    const partLines = key === 'all' ? bill.lines : bill.lines.filter((line) => line.part === key);

    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-outline bg-surface p-3">
            <p className="text-small text-muted">{t.totals.charges}</p>
            <p className="text-section font-bold text-ink">{formatRupiah(partTotals.charges_idr)}</p>
          </div>
          <div className="rounded-md border border-outline bg-surface p-3">
            <p className="text-small text-muted">{t.totals.payments}</p>
            <p className="text-section font-bold text-success">{formatRupiah(partTotals.payments_idr)}</p>
          </div>
          <div className="rounded-md border border-outline bg-surface p-3">
            <p className="text-small text-muted">{t.totals.balance}</p>
            <p className="text-section font-bold text-ink">{formatRupiah(partTotals.balance_idr)}</p>
          </div>
        </div>

        {partLines.length === 0 ? (
          <Empty message={t.emptyLines} />
        ) : (
          <div className="overflow-x-auto rounded-md border border-outline bg-surface">
            <table className="w-full border-collapse text-left text-body">
              <thead>
                <tr className="border-b border-outline text-small text-muted">
                  <th className="p-3 font-semibold">{t.columns.date}</th>
                  <th className="p-3 font-semibold">{t.columns.text}</th>
                  <th className="p-3 font-semibold">{t.columns.part}</th>
                  <th className="p-3 text-right font-semibold">{t.columns.amount}</th>
                  <th className="p-3 font-semibold">{t.columns.actions}</th>
                </tr>
              </thead>
              <tbody>
                {partLines.map((line) => {
                  const canAct = !line.is_reversed && line.reverses_line_id === null;
                  return (
                    <tr key={line.id} className="border-b border-outline/60">
                      <td className="whitespace-nowrap p-3 text-small text-muted">{line.business_date}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink">{line.description}</span>
                          {line.receipt_number && (
                            <span className="text-small text-muted">({line.receipt_number})</span>
                          )}
                          {line.is_reversed && <StatusLabel tone="waiting">{t.reversedTag}</StatusLabel>}
                          {line.reverses_line_id !== null && <StatusLabel tone="bad">{t.reversalTag}</StatusLabel>}
                        </div>
                        {line.reason && (
                          <p className="text-small text-muted">{fill(t.reasonLabel, { reason: line.reason })}</p>
                        )}
                      </td>
                      <td className="p-3 font-semibold text-ink">{line.part}</td>
                      <td className="whitespace-nowrap p-3 text-right font-semibold text-ink">
                        {formatRupiah(line.amount_idr)}
                      </td>
                      <td className="p-3">
                        {canAct && (
                          <div className="flex flex-wrap gap-2">
                            {bill.can_reverse && (
                              <Button
                                kind="second"
                                onClick={() => {
                                  setReverseTarget(line);
                                  setReverseReason('');
                                  setReverseError(null);
                                }}
                              >
                                {t.reverseButton}
                              </Button>
                            )}
                            <Button
                              kind="second"
                              onClick={() => {
                                setMoveTarget(line);
                                setMovePart(line.part === 'A' ? 'B' : 'A');
                                setMoveError(null);
                              }}
                            >
                              {t.moveButton}
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href="/admin/bookings" className="text-small font-semibold text-link hover:underline">
            {t.backToBookings}
          </Link>
          <h1 className="text-title font-bold">{fill(t.title, { reference: bill.booking.reference })}</h1>
          <p className="text-small text-muted">
            {bill.booking.guest_name}
            {bill.booking.check_in && bill.booking.check_out
              ? ` · ${bill.booking.check_in} to ${bill.booking.check_out}`
              : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button kind="main" onClick={openAddCharge}>
            {t.addCharge}
          </Button>
        </div>
      </div>

      <Card title={t.tabsLabel}>
        <Tabs
          label={t.tabsLabel}
          tabs={[
            { key: 'all', title: t.tabs.all, content: renderPartView('all') },
            { key: 'A', title: t.tabs.A, content: renderPartView('A') },
            { key: 'B', title: t.tabs.B, content: renderPartView('B') },
            { key: 'C', title: t.tabs.C, content: renderPartView('C') },
          ]}
        />
      </Card>

      <BookingRequestsCard
        bookingId={bookingId}
        bookingStatus={bill.booking.status}
        onBookingChanged={() => void load()}
      />

      <BookingMessagesCard bookingId={bookingId} />

      {/* C13 Add charge modal (T-238) */}
      <Dialog
        open={chargeOpen}
        onClose={() => setChargeOpen(false)}
        closeText={words.frame.close}
        title={t.addChargeTitle}
      >
        <div className="flex flex-col gap-3">
          <SelectField
            label={t.category}
            value={category}
            onChange={(e) => setCategory(e.target.value as BillChargeCategory)}
          >
            {BILL_CHARGE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t.categories[cat]}
              </option>
            ))}
          </SelectField>
          <TextField
            label={t.amount}
            inputMode="numeric"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
          />
          <TextField
            label={t.quantity}
            hint={t.quantityHint}
            inputMode="numeric"
            value={quantityText}
            onChange={(e) => setQuantityText(e.target.value)}
          />
          <TextField label={t.note} value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
          <SelectField label={t.part} value={part} onChange={(e) => setPart(e.target.value as BillPart)}>
            {BILL_PARTS.map((p) => (
              <option key={p} value={p}>
                {t.tabs[p]}
              </option>
            ))}
          </SelectField>

          {bill.can_reverse && (
            <label className="flex items-center gap-2 text-body text-ink">
              <input type="checkbox" checked={noTax} onChange={(e) => setNoTax(e.target.checked)} />
              <span>{t.noTax}</span>
            </label>
          )}

          {(noTax || bill.booking.status === 'checked_out') && (
            <TextAreaField
              label={t.reason}
              hint={t.reasonHint}
              value={chargeReason}
              onChange={(e) => setChargeReason(e.target.value)}
            />
          )}

          {chargePreview && (
            <dl className="flex flex-col gap-1 rounded-md border border-outline bg-info-soft/30 p-3 text-small">
              <div className="font-bold text-ink">{t.previewTitle}</div>
              <div className="flex justify-between">
                <dt className="text-muted">{t.previewSubtotal}</dt>
                <dd>{formatRupiah(chargePreview.price)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">{t.previewService}</dt>
                <dd>{formatRupiah(chargePreview.serviceCharge)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">{t.previewTax}</dt>
                <dd>{formatRupiah(chargePreview.tax)}</dd>
              </div>
              <div className="flex justify-between border-t border-outline pt-1 font-bold text-ink">
                <dt>{t.previewTotal}</dt>
                <dd>{formatRupiah(chargePreview.total)}</dd>
              </div>
            </dl>
          )}

          {chargeError && <Note>{chargeError}</Note>}

          <div className="flex justify-end gap-2">
            <Button kind="second" onClick={() => setChargeOpen(false)}>
              {words.review.secondButton}
            </Button>
            <Button kind="main" busy={savingCharge} onClick={() => void onSubmitCharge()}>
              {savingCharge ? t.savingCharge : t.saveCharge}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* C14 Reverse line modal (T-228) */}
      <Dialog
        open={reverseTarget !== null}
        onClose={() => setReverseTarget(null)}
        closeText={words.frame.close}
        title={t.reverseTitle}
      >
        <div className="flex flex-col gap-3">
          <p className="text-small text-muted">{t.reverseHint}</p>
          {reverseTarget && (
            <p className="text-body font-semibold text-ink">
              {reverseTarget.description} ({formatRupiah(reverseTarget.amount_idr)})
            </p>
          )}
          <TextAreaField
            label={t.reason}
            hint={t.reasonHint}
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
          />
          {reverseError && <Note>{reverseError}</Note>}
          <div className="flex justify-end gap-2">
            <Button kind="second" onClick={() => setReverseTarget(null)}>
              {words.review.secondButton}
            </Button>
            <Button kind="danger" busy={reversing} onClick={() => void onSubmitReverse()}>
              {t.reverseConfirm}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* C15 Move line modal */}
      <Dialog
        open={moveTarget !== null}
        onClose={() => setMoveTarget(null)}
        closeText={words.frame.close}
        title={t.moveTitle}
      >
        <div className="flex flex-col gap-3">
          {moveTarget && (
            <p className="text-body font-semibold text-ink">
              {moveTarget.description} ({formatRupiah(moveTarget.amount_idr)})
            </p>
          )}
          <SelectField label={t.part} value={movePart} onChange={(e) => setMovePart(e.target.value as BillPart)}>
            {BILL_PARTS.filter((p) => p !== moveTarget?.part).map((p) => (
              <option key={p} value={p}>
                {t.tabs[p]}
              </option>
            ))}
          </SelectField>
          {moveError && <Note>{moveError}</Note>}
          <div className="flex justify-end gap-2">
            <Button kind="second" onClick={() => setMoveTarget(null)}>
              {words.review.secondButton}
            </Button>
            <Button kind="main" busy={moving} onClick={() => void onSubmitMove()}>
              {t.moveConfirm}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
