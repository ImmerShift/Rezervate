import { formatRupiah, type Messages } from '@rezervate/i18n';
import { StatusLabel, type StatusTone, Table } from '@rezervate/ui';
import { BOOKINGS, type SampleStatus } from './sample.ts';

const TONES: Record<SampleStatus, StatusTone> = {
  confirmed: 'info',
  hold: 'waiting',
  inHouse: 'good',
  cancelled: 'bad',
  checkedOut: 'plain',
};

export function BookingTable({ words }: { words: Messages['review'] }) {
  return (
    <Table
      label={words.bookings}
      rows={BOOKINGS}
      rowKey={(row) => row.code}
      columns={[
        { key: 'code', title: words.code, cell: (row) => <strong>{row.code}</strong> },
        { key: 'guest', title: words.guest, cell: (row) => row.guest },
        { key: 'room', title: words.room, cell: (row) => row.room },
        { key: 'dates', title: words.dates, cell: (row) => row.dates },
        {
          key: 'status',
          title: words.status,
          cell: (row) => <StatusLabel tone={TONES[row.status]}>{words[row.status]}</StatusLabel>,
        },
        { key: 'balance', title: words.balance, end: true, cell: (row) => formatRupiah(row.balance) },
      ]}
    />
  );
}
