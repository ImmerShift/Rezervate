'use client';

import { formatRupiah, LANGUAGES, type Language, messages } from '@rezervate/i18n';
import {
  Button,
  Card,
  Dialog,
  Empty,
  Failed,
  Loading,
  Note,
  SelectField,
  SidePanel,
  Tabs,
  TextField,
} from '@rezervate/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { BookingTable } from './booking-table.tsx';

const SWATCHES = [
  'bg-primary',
  'bg-navy',
  'bg-light-blue',
  'bg-lime',
  'bg-background',
  'bg-success',
  'bg-warning',
  'bg-error',
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="text-section font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function PartsPage({ language }: { language: Language }) {
  const all = messages(language);
  const words = all.review;
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [panel, setPanel] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!saving) return;
    const done = setTimeout(() => setSaving(false), 2500);
    return () => clearTimeout(done);
  }, [saving]);

  const link = (path: string) => `${path}?lang=${language}`;

  return (
    <main lang={language} className="mx-auto flex max-w-4xl flex-col gap-8 p-4 lg:p-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-title font-bold">{words.title}</h1>
        <p className="text-muted">{words.intro}</p>
        <nav className="flex flex-wrap gap-x-4">
          <a
            className="inline-flex min-h-11 items-center font-semibold text-link underline"
            href={link('/review/staff')}
          >
            {words.staffScreen}
          </a>
          <a
            className="inline-flex min-h-11 items-center font-semibold text-link underline"
            href={link('/review/guest')}
          >
            {words.guestPage}
          </a>
          <span className="inline-flex min-h-11 items-center gap-2">
            {words.language}:
            {LANGUAGES.map((item) => (
              <a
                key={item}
                href={`/review?lang=${item}`}
                aria-current={item === language ? 'true' : undefined}
                className={`inline-flex size-11 items-center justify-center rounded-md uppercase ${item === language ? 'bg-info-soft font-bold' : 'text-link underline'}`}
              >
                {item}
              </a>
            ))}
          </span>
        </nav>
      </header>

      <Section title={words.colors}>
        <div aria-hidden="true" className="flex flex-wrap gap-2">
          {SWATCHES.map((color) => (
            <span key={color} className={`size-12 rounded-md border border-outline ${color}`} />
          ))}
        </div>
        <Card>
          <p className="text-title font-bold">{words.textTitle}</p>
          <p className="text-section font-bold">{words.textSection}</p>
          <p>{words.textBody}</p>
          <p className="text-small text-muted">{words.textSmall}</p>
        </Card>
      </Section>

      <Section title={words.buttons}>
        <div className="flex flex-wrap items-center gap-2">
          <Button kind="main" busy={saving} busyText={words.saving} onClick={() => setSaving(true)}>
            {words.mainButton}
          </Button>
          <Button>{words.secondButton}</Button>
          <Button kind="danger">{words.dangerButton}</Button>
          <Button kind="main" icon="add">
            {words.addButton}
          </Button>
          <Button kind="main" disabled>
            {words.mainButton}
          </Button>
        </div>
        <p className="text-small text-muted">{words.pressToSave}</p>
      </Section>

      <Section title={words.fields}>
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={words.guestName} defaultValue="Ana Example" autoComplete="off" />
            <TextField label={words.email} defaultValue="ana@" error={words.emailError} autoComplete="off" />
            <TextField label={words.phone} hint={words.phoneHint} type="tel" autoComplete="off" />
            <SelectField label={words.source}>
              <option>{words.sourceDirect}</option>
              <option>{words.sourcePhone}</option>
            </SelectField>
          </div>
        </Card>
      </Section>

      <Section title={words.tableTitle}>
        <BookingTable words={words} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Card title={words.cardTitle} level={3}>
            <p className="text-title font-bold tabular-nums">{formatRupiah(3_304_660)}</p>
          </Card>
          <Note>{words.cardNote}</Note>
        </div>
      </Section>

      <Section title={words.layers}>
        <Tabs
          label={words.layers}
          tabs={[
            { key: 'arrivals', title: `${words.arrivals} (3)`, content: <p>{words.arrivalsText}</p> },
            { key: 'departures', title: `${words.departures} (2)`, content: <p>{words.departuresText}</p> },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDialog(true)}>{words.openDialog}</Button>
          <Button onClick={() => setPanel(true)}>{words.openPanel}</Button>
        </div>
        <Dialog open={dialog} onClose={() => setDialog(false)} closeText={all.frame.close} title={words.dialogTitle}>
          <p>{words.dialogText}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={() => setDialog(false)}>{words.keep}</Button>
            <Button kind="danger" onClick={() => setDialog(false)}>
              {words.dangerButton}
            </Button>
          </div>
        </Dialog>
        <SidePanel open={panel} onClose={() => setPanel(false)} closeText={all.frame.close} title={words.panelTitle}>
          <BookingTable words={words} />
        </SidePanel>
      </Section>

      <Section title={words.states}>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Loading key={round} words={all.states} onRetry={() => setRound(round + 1)} />
            <Button onClick={() => setRound(round + 1)}>{words.showLoading}</Button>
          </div>
          <Empty message={words.emptyText} action={<Button icon="add">{words.addButton}</Button>} />
          <Failed words={all.states} onRetry={() => setRound(round + 1)} />
        </div>
      </Section>
    </main>
  );
}
