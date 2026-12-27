'use client';

// The room types and rooms of a hotel, and its closed dates (6.2, 6.5).
import { can } from '@rezervate/domain';
import { fill, formatRupiah, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Dialog, Failed, Loading, Note, SidePanel, StatusLabel } from '@rezervate/ui';
import { useEffect, useState } from 'react';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { ClosedDates } from './closed-dates.tsx';
import { Photos } from './photos.tsx';
import { RoomForm, TypeForm } from './room-forms.tsx';
import type { Room, RoomList, RoomType } from './types.ts';

/** The form that is open. `room: null` adds a room. `type: null` adds a type. */
type Editing = { type: RoomType | null } | { typeId: number; room: Room | null };

export function Rooms() {
  const { user, active_hotel_id } = useMe();
  const language = toLanguage(user.locale);
  const words = messages(language);
  const text = words.rooms;
  const { data, failed, load } = useLoad<RoomList>('/admin/room-types', active_hotel_id);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saved, setSaved] = useState(false);
  /** The room type or room whose photos are open. */
  const [pictured, setPictured] = useState<{ name: string; query: string } | null>(null);
  // A save of the closed dates list shows the new rooms, so it reads them again.
  const [changes, setChanges] = useState(0);

  // 6.1.6. The browser asks when the person closes or reloads the page.
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [dirty]);

  function open(form: Editing) {
    setSaved(false);
    setDirty(false);
    setEditing(form);
  }

  function close() {
    setAsking(false);
    setDirty(false);
    setEditing(null);
  }

  async function afterSave() {
    close();
    await load();
    setChanges((count) => count + 1);
    setSaved(true);
  }

  const title = <h1 className="text-title font-bold">{words.menuItems.rooms}</h1>;
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        {title}
        {failed ? <Failed words={words.states} onRetry={load} /> : <Loading words={words.states} onRetry={load} />}
      </div>
    );
  }

  const mayChange = can(user.role, 'changeRooms');
  const rooms = data.items.flatMap((type) => type.rooms);
  const nameOf = (id: number) => rooms.find((room) => room.id === id)?.name ?? '';

  /** The type or room that the form edits, from the newest list. */
  const current = () => {
    if (!editing) return null;
    if ('type' in editing) {
      const type = editing.type && (data.items.find(({ id }) => id === editing.type?.id) ?? editing.type);
      return {
        title: type ? text.editType : text.newType,
        form: (
          <TypeForm
            key={`type-${type?.id}-${type?.version}`}
            type={type}
            propertyId={data.hotel.id}
            onDirty={() => setDirty(true)}
            onSaved={afterSave}
            onReload={load}
          />
        ),
      };
    }
    const room = editing.room && (rooms.find(({ id }) => id === editing.room?.id) ?? editing.room);
    // A room that is inside a different unit, or that has rooms inside, cannot go inside this one (6.2.16).
    const others = rooms.filter(
      (other) =>
        other.is_active &&
        other.id !== room?.id &&
        other.part_ids.length === 0 &&
        !rooms.some((whole) => whole.id !== room?.id && whole.part_ids.includes(other.id)),
    );
    const isPart = rooms.some((whole) => room && whole.part_ids.includes(room.id));
    return {
      title: room ? text.editRoom : text.newRoom,
      form: (
        <RoomForm
          key={`room-${room?.id}-${room?.version}`}
          room={room}
          typeId={editing.typeId}
          others={isPart ? [] : others}
          onDirty={() => setDirty(true)}
          onSaved={afterSave}
          onReload={load}
        />
      ),
    };
  };
  const panel = current();

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {title}
        {mayChange && (
          <Button kind="main" icon="add" onClick={() => open({ type: null })}>
            {text.addType}
          </Button>
        )}
      </div>
      {!mayChange && <Note>{text.readOnly}</Note>}
      <p role="status" className="font-semibold text-success">
        {saved && text.saved}
      </p>
      {data.items.length === 0 && <Note>{text.empty}</Note>}

      {data.items.map((type) => (
        <Card
          key={type.id}
          title={type.name}
          action={
            mayChange && (
              <Button onClick={() => open({ type })}>
                {text.edit}
                <span className="sr-only"> {type.name}</span>
              </Button>
            )
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setPictured({ name: type.name, query: `room_type_id=${type.id}` })}>
              {text.photos.button}
              <span className="sr-only"> {type.name}</span>
            </Button>
            <StatusLabel tone="info">{text.modes[type.inventory_mode]}</StatusLabel>
            {!type.is_active && <StatusLabel tone="bad">{text.off}</StatusLabel>}
          </div>
          <p>
            <span className="font-semibold">{fill(text.price, { price: formatRupiah(type.base_rate_idr) })}</span>
            <span className="block text-small text-muted">
              {fill(text.guests, { included: type.guests_included, max: type.max_guests })}
            </span>
            <span className="block text-small text-muted">{fill(text.count, { count: type.rooms.length })}</span>
          </p>
          {type.rooms.length === 0 && <p className="text-muted">{text.noRooms}</p>}
          <ul className="flex flex-col divide-y divide-outline">
            {type.rooms.map((room) => {
              const whole = rooms.find((other) => other.part_ids.includes(room.id));
              return (
                <li key={room.id} className="flex flex-wrap items-center gap-2 py-2">
                  <div className="min-w-40 flex-1">
                    <p className="font-bold">
                      {room.name} <span className="text-small font-semibold text-muted">{room.code}</span>
                    </p>
                    {room.part_ids.length > 0 && (
                      <p className="text-small text-muted">
                        {fill(text.wholeOf, { rooms: room.part_ids.map(nameOf).join(', ') })}
                      </p>
                    )}
                    {whole && <p className="text-small text-muted">{fill(text.partOf, { room: whole.name })}</p>}
                  </div>
                  {!room.is_active && <StatusLabel tone="bad">{text.off}</StatusLabel>}
                  {room.is_active && !room.bookable_online && <StatusLabel tone="waiting">{text.offline}</StatusLabel>}
                  <Button onClick={() => setPictured({ name: room.name, query: `room_id=${room.id}` })}>
                    {text.photos.button}
                    <span className="sr-only"> {room.name}</span>
                  </Button>
                  {mayChange && (
                    <Button onClick={() => open({ typeId: type.id, room })}>
                      {text.edit}
                      <span className="sr-only"> {room.name}</span>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {mayChange &&
            type.is_active &&
            !(type.inventory_mode === 'unique' && type.rooms.some((r) => r.is_active)) && (
              <div>
                <Button icon="add" onClick={() => open({ typeId: type.id, room: null })}>
                  {text.addRoom}
                  <span className="sr-only"> {type.name}</span>
                </Button>
              </div>
            )}
        </Card>
      ))}

      <ClosedDates key={changes} />

      <SidePanel
        open={panel !== null}
        onClose={() => (dirty ? setAsking(true) : close())}
        closeText={words.frame.close}
        title={panel?.title ?? ''}
      >
        {panel?.form}
      </SidePanel>
      <SidePanel
        open={pictured !== null}
        onClose={() => setPictured(null)}
        closeText={words.frame.close}
        title={pictured ? fill(text.photos.title, { name: pictured.name }) : ''}
      >
        {pictured && <Photos key={pictured.query} query={pictured.query} mayChange={mayChange} />}
      </SidePanel>
      <Dialog open={asking} onClose={() => setAsking(false)} closeText={words.frame.close} title={text.leaveTitle}>
        <p>{text.leaveText}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setAsking(false)}>{text.stay}</Button>
          <Button kind="danger" onClick={close}>
            {text.leave}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
