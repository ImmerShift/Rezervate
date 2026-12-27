// A status always has words. The color only helps (27.6.5).

export type StatusTone = 'good' | 'waiting' | 'bad' | 'info' | 'plain';

const TONES: Record<StatusTone, string> = {
  good: 'bg-success-soft text-success border-transparent',
  waiting: 'bg-warning-soft text-warning border-transparent',
  bad: 'bg-error-soft text-error border-transparent',
  info: 'bg-info-soft text-ink border-transparent',
  plain: 'bg-surface text-muted border-outline',
};

export function StatusLabel({ tone, children }: { tone: StatusTone; children: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-small font-semibold ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
