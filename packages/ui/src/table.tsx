import type { ReactNode } from 'react';

export interface Column<Row> {
  key: string;
  title: string;
  /** Money and counts line up on the right. */
  end?: boolean;
  cell: (row: Row) => ReactNode;
}

/** A wide table scrolls inside its box. The page does not scroll to the side (34.4.9). */
export function Table<Row>({
  label,
  columns,
  rows,
  rowKey,
}: {
  label: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
}) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a keyboard user needs focus here to scroll a wide table.
    <section aria-label={label} tabIndex={0} className="overflow-x-auto rounded-lg border border-outline bg-surface">
      <table className="w-full border-collapse text-body tabular-nums">
        <thead>
          <tr className="bg-info-soft">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`whitespace-nowrap px-4 py-2 font-bold ${column.end ? 'text-right' : 'text-left'}`}
              >
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-t border-outline">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`h-11 whitespace-nowrap px-4 py-1 ${column.end ? 'text-right' : 'text-left'}`}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
