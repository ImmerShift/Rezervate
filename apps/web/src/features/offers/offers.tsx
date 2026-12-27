'use client';

// Vouchers and extras (6.7): 2 lists on 1 screen.
import { can } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, StatusLabel, Tabs } from '@rezervate/ui';
import { useState } from 'react';
import { amountShown, dayShown } from '../prices/shared.ts';
import type { RoomList } from '../rooms/types.ts';
import { EditPanel } from '../staff/edit-panel.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { ExtraForm } from './extra-form.tsx';
import type { Extra, Listed, Voucher } from './types.ts';
import { VoucherForm } from './voucher-form.tsx';

export function Offers() {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.offers;
  const mayChange = can(user.role, 'changeVouchers');
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <h1 className="text-title font-bold">{words.menuItems.vouchers}</h1>
      {!mayChange && <Note>{text.readOnly}</Note>}
      <Tabs
        label={words.menuItems.vouchers}
        tabs={[
          { key: 'vouchers', title: text.tabs.vouchers, content: <Vouchers mayChange={mayChange} /> },
          { key: 'extras', title: text.tabs.extras, content: <Extras mayChange={mayChange} /> },
        ]}
      />
    </div>
  );
}

function Vouchers({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.offers;
  const list = useLoad<Listed<Voucher>>('/admin/vouchers', active_hotel_id);
  // Marketing and the front desk also read the rooms.
  const types = useLoad<RoomList>('/admin/room-types', active_hotel_id);
  /** `null` adds a voucher. */
  const [editing, setEditing] = useState<{ voucher: Voucher | null } | null>(null);
  const [saved, setSaved] = useState(false);

  const retry = () => Promise.all([list.load(), types.load()]);
  if (!list.data || !types.data) {
    return list.failed || types.failed ? (
      <Failed words={words.states} onRetry={retry} />
    ) : (
      <Loading words={words.states} onRetry={retry} />
    );
  }
  const rooms = types.data.items.flatMap((type) => type.rooms);
  const day = dayShown(language, { year: 'numeric' });

  return (
    <div className="flex flex-col gap-3">
      {mayChange && (
        <div>
          <Button
            kind="main"
            icon="add"
            onClick={() => {
              setSaved(false);
              setEditing({ voucher: null });
            }}
          >
            {text.addVoucher}
          </Button>
        </div>
      )}
      <p role="status" className="font-semibold text-success">
        {saved && words.rooms.saved}
      </p>
      {list.data.items.length === 0 && <Note>{text.noVouchers}</Note>}
      {list.data.items.map((voucher) => (
        <Card
          key={voucher.id}
          title={voucher.code}
          action={
            mayChange && (
              <Button
                onClick={() => {
                  setSaved(false);
                  setEditing({ voucher });
                }}
              >
                {words.plans.edit}
                <span className="sr-only"> {voucher.code}</span>
              </Button>
            )
          }
        >
          <div>
            <StatusLabel tone={voucher.is_active ? 'good' : 'bad'}>
              {voucher.is_active ? text.on : text.stopped}
            </StatusLabel>
          </div>
          <p>
            <span className="font-semibold">
              {fill(voucher.discount_type === 'percent' ? text.percentOff : text.amountOff, {
                value: amountShown(voucher.discount_value),
              })}
            </span>
            <span className="block text-small text-muted">
              {fill(voucher.max_uses ? text.usedOf : text.used, {
                count: voucher.uses_count,
                max: voucher.max_uses ?? 0,
              })}
            </span>
            {voucher.valid_until && (
              <span className="block text-small text-muted">
                {fill(text.until, { date: day(voucher.valid_until) })}
              </span>
            )}
          </p>
        </Card>
      ))}
      <EditPanel
        open={editing !== null}
        onClose={() => {
          setEditing(null);
          list.load();
        }}
        title={editing?.voucher ? text.editVoucher : text.newVoucher}
      >
        {editing && (
          <VoucherForm
            key={`${editing.voucher?.id}-${editing.voucher?.version}`}
            voucher={editing.voucher}
            propertyId={list.data.hotel.id}
            // A room that is switched off stays in the list while the voucher has it.
            rooms={rooms.filter((room) => room.is_active || editing.voucher?.room_ids.includes(room.id))}
            onSaved={async () => {
              setEditing(null);
              await list.load();
              setSaved(true);
            }}
          />
        )}
      </EditPanel>
    </div>
  );
}

function Extras({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.offers;
  const { data, failed, load } = useLoad<Listed<Extra>>('/admin/extras', active_hotel_id);
  /** `null` adds an extra. */
  const [editing, setEditing] = useState<{ extra: Extra | null } | null>(null);
  const [saved, setSaved] = useState(false);

  if (!data) {
    return failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />;
  }
  return (
    <div className="flex flex-col gap-3">
      {mayChange && (
        <div>
          <Button
            kind="main"
            icon="add"
            onClick={() => {
              setSaved(false);
              setEditing({ extra: null });
            }}
          >
            {text.addExtra}
          </Button>
        </div>
      )}
      <p role="status" className="font-semibold text-success">
        {saved && words.rooms.saved}
      </p>
      {data.items.length === 0 && <Note>{text.noExtras}</Note>}
      {data.items.map((extra) => (
        <Card
          key={extra.id}
          title={extra.name}
          action={
            mayChange && (
              <Button
                onClick={() => {
                  setSaved(false);
                  setEditing({ extra });
                }}
              >
                {words.plans.edit}
                <span className="sr-only"> {extra.name}</span>
              </Button>
            )
          }
        >
          <div className="flex flex-wrap gap-2">
            {!extra.is_active && <StatusLabel tone="bad">{text.stopped}</StatusLabel>}
            {extra.is_active && !extra.is_public && <StatusLabel tone="waiting">{text.hidden}</StatusLabel>}
          </div>
          <p>
            <span className="font-semibold">
              {fill(text.per[extra.pricing_mode], { price: amountShown(extra.price_idr) })}
            </span>
            {extra.description && <span className="block break-words text-small text-muted">{extra.description}</span>}
          </p>
        </Card>
      ))}
      <EditPanel
        open={editing !== null}
        onClose={() => {
          setEditing(null);
          load();
        }}
        title={editing?.extra ? text.editExtra : text.newExtra}
      >
        {editing && (
          <ExtraForm
            key={`${editing.extra?.id}-${editing.extra?.version}`}
            extra={editing.extra}
            propertyId={data.hotel.id}
            onSaved={async () => {
              setEditing(null);
              await load();
              setSaved(true);
            }}
          />
        )}
      </EditPanel>
    </div>
  );
}
