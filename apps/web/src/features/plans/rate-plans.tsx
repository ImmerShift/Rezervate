'use client';

// Rate plans, cancel rules and house rules (6.6): 3 lists on 1 screen.
import { can } from '@rezervate/domain';
import { fill, messages, toLanguage } from '@rezervate/i18n';
import { Button, Card, Failed, Loading, Note, StatusLabel, Tabs } from '@rezervate/ui';
import { useState } from 'react';
import { amountShown } from '../prices/shared.ts';
import type { RoomList } from '../rooms/types.ts';
import { EditPanel } from '../staff/edit-panel.tsx';
import { useMe } from '../staff/staff-shell.tsx';
import { useLoad } from '../staff/use-load.ts';
import { CancelRules } from './cancel-rules.tsx';
import { HouseRules } from './house-rules.tsx';
import { PlanForm } from './plan-form.tsx';
import type { Plan, Rules } from './types.ts';

export function RatePlans({ start }: { start?: string | undefined }) {
  const { user } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.plans;
  const mayChange = can(user.role, 'changeRooms');
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <h1 className="text-title font-bold">{words.menuItems.ratePlans}</h1>
      {!mayChange && <Note>{text.readOnly}</Note>}
      <Tabs
        label={words.menuItems.ratePlans}
        start={start}
        tabs={[
          { key: 'plans', title: text.tabs.plans, content: <Plans mayChange={mayChange} /> },
          { key: 'rules', title: text.tabs.rules, content: <CancelRules mayChange={mayChange} /> },
          { key: 'house', title: text.tabs.house, content: <HouseRules mayChange={mayChange} /> },
        ]}
      />
    </div>
  );
}

function Plans({ mayChange }: { mayChange: boolean }) {
  const { user, active_hotel_id } = useMe();
  const words = messages(toLanguage(user.locale));
  const text = words.plans;
  const plans = useLoad<{ items: Plan[] }>('/admin/rate-plans', active_hotel_id);
  const rules = useLoad<Rules>('/admin/policies', active_hotel_id);
  const types = useLoad<RoomList>('/admin/room-types', active_hotel_id);
  /** `null` adds a rate plan. */
  const [editing, setEditing] = useState<{ plan: Plan | null } | null>(null);
  const [saved, setSaved] = useState(false);

  const retry = () => Promise.all([plans.load(), rules.load(), types.load()]);
  if (!plans.data || !rules.data || !types.data) {
    return plans.failed || rules.failed || types.failed ? (
      <Failed words={words.states} onRetry={retry} />
    ) : (
      <Loading words={words.states} onRetry={retry} />
    );
  }
  const allRooms = types.data.items.flatMap((type) => type.rooms);
  const rooms = allRooms.filter((room) => room.is_active);
  const summary = (plan: Plan) =>
    plan.derivation_type === 'none'
      ? text.same
      : fill(plan.derivation_type === 'percent' ? text.percent : text.fixed, {
          value: `${plan.derivation_value > 0 ? '+' : ''}${amountShown(plan.derivation_value)}`,
        });

  return (
    <div className="flex flex-col gap-3">
      {!rules.data.items.length && <Note>{text.needRule}</Note>}
      {mayChange && rules.data.items.length > 0 && rooms.length > 0 && (
        <div>
          <Button
            kind="main"
            icon="add"
            onClick={() => {
              setSaved(false);
              setEditing({ plan: null });
            }}
          >
            {text.add}
          </Button>
        </div>
      )}
      <p role="status" className="font-semibold text-success">
        {saved && words.rooms.saved}
      </p>
      {plans.data.items.length === 0 && <Note>{text.noPlans}</Note>}
      {plans.data.items.map((plan) => (
        <Card
          key={plan.id}
          title={plan.name}
          action={
            mayChange && (
              <Button
                onClick={() => {
                  setSaved(false);
                  setEditing({ plan });
                }}
              >
                {text.edit}
                <span className="sr-only"> {plan.name}</span>
              </Button>
            )
          }
        >
          <div className="flex flex-wrap gap-2">
            {!plan.is_active && <StatusLabel tone="bad">{text.off}</StatusLabel>}
            {plan.is_active && !plan.is_public && <StatusLabel tone="waiting">{text.hidden}</StatusLabel>}
          </div>
          <p>
            <span className="font-semibold">{summary(plan)}</span>
            <span className="block text-small text-muted">
              {[
                plan.code,
                text.mealNames[plan.meals_included],
                rules.data?.items.find((rule) => rule.id === plan.policy_id)?.name,
              ]
                .filter(Boolean)
                .join('. ')}
            </span>
            <span className="block text-small text-muted">
              {rooms
                .filter((room) => plan.room_ids.includes(room.id))
                .map((room) => room.name)
                .join(', ')}
            </span>
          </p>
        </Card>
      ))}
      <EditPanel
        open={editing !== null}
        onClose={() => {
          setEditing(null);
          plans.load();
        }}
        title={editing?.plan ? text.editTitle : text.newTitle}
      >
        {editing && (
          <PlanForm
            key={`${editing.plan?.id}-${editing.plan?.version}`}
            plan={editing.plan}
            rules={rules.data.items}
            // A room that is switched off stays in the list while the plan has it.
            rooms={allRooms.filter((room) => room.is_active || editing.plan?.room_ids.includes(room.id))}
            onSaved={async () => {
              setEditing(null);
              await plans.load();
              setSaved(true);
            }}
          />
        )}
      </EditPanel>
    </div>
  );
}
