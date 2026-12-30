import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  Badge,
  Empty,
  ModalHeader,
  ModalPage,
  ProgressBar,
  Resource,
  SectionHeader,
  Tabs,
} from './components';
import { useTheme } from './theme';
import { missionBoard, renderDirective } from '../core/missions';
import type { Mission, MissionDefinition, MissionWeek } from '../core/missionTypes';
import type { Catalog, Progression } from '../core/types';
import type { AppModel } from '../state/useApp';

type Tab = 'active' | 'done' | 'upcoming';

const day = (at?: number) =>
  at ? new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' }) : undefined;
const when = (at?: number) => {
  if (!at) return undefined;
  const ms = at - Date.now();
  if (ms <= 0) return 'now';
  const hours = Math.round(ms / 3600000);
  return hours < 24 ? `${Math.max(1, hours)}h` : `${Math.round(hours / 24)}d`;
};
const xp = (value?: number) => (value ? `+${value.toLocaleString()} XP` : undefined);

function MissionCard({ mission }: { mission: Mission }) {
  const { C, S } = useTheme();
  const pct = mission.target ? mission.progress / mission.target : 0;
  return (
    <View testID={`mission-${mission.id}`} style={[S.card, { gap: 10 }]}>
      <View style={[S.between, { alignItems: 'flex-start', gap: 10 }]}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={S.h3} numberOfLines={2}>
            {mission.title}
          </Text>

        </View>
        {mission.complete ? (
          <Badge text="DONE" color={C.mint} />
        ) : (
          <Text style={[S.small, { fontVariant: ['tabular-nums'], color: C.subtle }]}>
            {xp(mission.xpGrant)}
          </Text>
        )}
      </View>
      {mission.objectives.map((objective) => (
        <View key={objective.id} style={{ gap: 6 }}>
          {mission.objectives.length > 1 || objective.directive !== mission.title ? (
            <Text style={S.body} numberOfLines={2}>
              {objective.directive}
            </Text>
          ) : null}
          <ProgressBar
            value={mission.complete ? objective.target : objective.progress}
            max={objective.target}
            color={mission.complete ? C.mint : undefined}
          />
          <View style={S.between}>
            <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
              {(mission.complete ? objective.target : objective.progress).toLocaleString()} /{' '}
              {objective.target.toLocaleString()}
            </Text>
            <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
              {Math.round(
                100 *
                  (mission.complete
                    ? 1
                    : Math.min(1, objective.progress / (objective.target || 1))),
              )}
              %
            </Text>
          </View>
        </View>
      ))}
      {!mission.objectives.length && (
        <ProgressBar
          value={mission.progress}
          max={mission.target}
          color={mission.complete ? C.mint : undefined}
        />
      )}
      {mission.expiresAt ? (
        <Text style={S.small}>
          Expires in {when(mission.expiresAt)} · {day(mission.expiresAt)}
        </Text>
      ) : null}

    </View>
  );
}

function DefinitionCard({
  definition,
  note,
  done = false,
}: {
  definition: MissionDefinition;
  note?: string;
  done?: boolean;
}) {
  const { C, S } = useTheme();
  const directive = definition.objectives[0];
  return (
    <View testID={`mission-preview-${definition.id}`} style={[S.card, { gap: 6 }]}>
      <View style={[S.between, { gap: 10, alignItems: 'flex-start' }]}>
        <Text style={[S.h3, { flex: 1 }]} numberOfLines={2}>
          {definition.title}
        </Text>
        {done ? (
          <Badge text="DONE" color={C.mint} />
        ) : (
          <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>{xp(definition.xpGrant)}</Text>
        )}
      </View>
      <Text style={S.body}>Target {(directive?.target ?? definition.target).toLocaleString()}</Text>
      {note ? <Text style={S.small}>{note}</Text> : null}
    </View>
  );
}

function WeekSelector({
  weeks,
  value,
  onChange,
}: {
  weeks: MissionWeek[];
  value: string;
  onChange(group: string): void;
}) {
  const { C, S } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
    >
      {weeks.map((week) => {
        const selected = week.group === value;
        return (
          <Pressable
            key={week.group}
            testID={`mission-week-${week.group}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${week.label}, unlocks ${day(week.activatesAt) ?? 'later'}`}
            onPress={() => onChange(week.group)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: 14,
              borderWidth: 1,
              alignItems: 'center',
              gap: 2,
              borderColor: selected ? C.accent : C.border,
              backgroundColor: selected ? `${C.accent}16` : C.surface,
            }}
          >
            <Text style={[S.small, { fontWeight: '700', color: selected ? C.ink : C.subtle }]}>
              {week.label}
            </Text>
            <Text style={[S.small, { fontSize: 10 }]}>{day(week.activatesAt)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function DailyTicketCard({ ticket }: { ticket: NonNullable<Progression['dailyTicket']> }) {
  const { C, S } = useTheme();
  const milestones = ticket.milestones.slice(0, 4),
    completed = milestones.filter((milestone) => milestone.progress >= 4).length,
    doneToday = milestones.length >= 4 && completed === 4,
    current = milestones.find((milestone) => milestone.progress < 4);
  return (
    <View testID="daily-checkpoints" style={[S.card, { gap: 10 }]}>
      <View style={S.between}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={S.small}>DAILY CHECKPOINTS</Text>
          <Text style={S.h2}>
            {doneToday ? 'Done for today' : `${completed}/4 complete`}
          </Text>
        </View>
        <Feather
          name={doneToday ? 'check-circle' : 'hexagon'}
          size={22}
          color={doneToday ? C.mint : C.accent}
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {milestones.map((milestone, index) => {
          const done = milestone.progress >= 4;
          return (
            <View
              key={index}
              style={{
                flex: 1,
                gap: 6,
                alignItems: 'center',
                borderRadius: 12,
                paddingVertical: 9,
                backgroundColor: done ? `${C.mint}18` : `${C.raised}99`,
              }}
            >
              <Text style={[S.small, { fontSize: 10, color: done ? C.mint : C.subtle }]}>
                {done ? 'DONE' : `POINT ${index + 1}`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 3 }}>
                {[0, 1, 2, 3].map((pip) => (
                  <View
                    key={pip}
                    style={{
                      width: 9,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor:
                        pip < milestone.progress ? (done ? C.mint : C.accent) : `${C.subtle}33`,
                    }}
                  />
                ))}
              </View>
              <Text style={[S.small, { fontSize: 10, fontVariant: ['tabular-nums'] }]}>
                {Math.min(4, milestone.progress)}/4{milestone.bonusApplied ? ' ×2' : ''}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={S.small}>
        {current
          ? `${4 - current.progress} ${4 - current.progress === 1 ? 'charge' : 'charges'} to the next checkpoint`
          : 'All four checkpoints are complete'}
        {ticket.refillsAt ? ` · refreshes in ${when(ticket.refillsAt)}` : ''}. Completed
        checkpoints grant XP and Kingdom Credits in game.
      </Text>
    </View>
  );
}

export function MissionsView({
  progression,
  catalog,
}: {
  progression: Progression;
  catalog: Catalog;
}) {
  const { C, S } = useTheme();
  const board = useMemo(
    () => missionBoard(progression.missions, progression, catalog),
    [progression, catalog],
  );
  const [tab, setTab] = useState<Tab>('active');
  const [week, setWeek] = useState<string | null>(null);

  const next = board.upcoming[0];
  const refillAt = board.weeklyRefillAt ?? next?.activatesAt;
  const headline =
    board.todo > 0
      ? `${board.todo} to do`
      : board.done.length
        ? 'All caught up'
        : 'No weekly missions';
  const detail = [
    board.done.length ? `${board.done.length} done this act` : undefined,
    refillAt
      ? `${next ? `${next.missions.length} more unlock` : 'Refills'} ${day(refillAt)} (in ${when(refillAt)})`
      : undefined,
  ]
    .filter(Boolean)
    .join(' · ');

  const tabs = [
    { id: 'active' as const, label: 'Active', count: board.active.length },
    { id: 'done' as const, label: 'Done', count: board.done.length },
    { id: 'upcoming' as const, label: 'Upcoming', count: board.upcoming.length },
  ];
  const selected = board.upcoming.find((w) => w.group === week) ?? board.upcoming[0];

  return (
    <View style={{ gap: 14 }}>
      <View testID="missions-summary" style={[S.card, { gap: 8 }]}>
        <View style={S.between}>
          <View style={{ gap: 3, flex: 1 }}>
            <Text style={S.small}>WEEKLY MISSIONS</Text>
            <Text style={S.h2}>{headline}</Text>
          </View>
          <Feather
            name={board.todo === 0 && board.done.length ? 'check-circle' : 'calendar'}
            size={22}
            color={board.todo === 0 && board.done.length ? C.accent : C.subtle}
          />
        </View>
        {detail ? <Text style={S.small}>{detail}</Text> : null}
      </View>

      {progression.dailyTicket ? <DailyTicketCard ticket={progression.dailyTicket} /> : null}

      <Tabs
        wrap
        value={tab}
        onChange={setTab}
        items={tabs.map((item) => ({
          id: item.id,
          label: item.count ? `${item.label} ${item.count}` : item.label,
        }))}
      />

      {tab === 'active' &&
        (board.active.length ? (
          board.active.map((mission) => <MissionCard key={mission.id} mission={mission} />)
        ) : board.done.length ? (
          <Empty
            icon="check-circle"
            title="You're all caught up"
            detail={`All ${board.done.length} weekly missions released this act are done.${refillAt ? ` The next ones unlock ${day(refillAt)}.` : ''}`}
          />
        ) : (
          <Empty
            icon="calendar"
            title="No weekly missions active"
            detail={refillAt ? `The next refill is ${day(refillAt)}.` : 'Pull down to refresh.'}
          />
        ))}

      {tab === 'done' && (
        <>
          <Text style={S.small}>
            Weekly missions stay open until the act ends, so released missions that are no longer in
            your active list are the ones you finished.
          </Text>
          {board.done.length ? (
            board.done.map((definition) => (
              <DefinitionCard
                key={definition.id}
                definition={definition}
                done
                note={definition.week ? `Week ${definition.week}` : undefined}
              />
            ))
          ) : (
            <Empty
              icon="inbox"
              title="Nothing finished yet"
              detail="Completed weekly missions appear here."
            />
          )}
        </>
      )}

      {tab === 'upcoming' && (
        <>
          {board.upcoming.length ? (
            <>
              <WeekSelector
                weeks={board.upcoming}
                value={selected?.group ?? ''}
                onChange={setWeek}
              />
              {selected && (
                <>
                  <SectionHeader
                    title={selected.label}
                    detail={
                      selected.activatesAt ? `Unlocks ${day(selected.activatesAt)}` : undefined
                    }
                  />
                  {selected.missions.map((definition) => (
                    <DefinitionCard key={definition.id} definition={definition} />
                  ))}
                </>
              )}
              <Text style={S.small}>
                This is Riot's published schedule, not a guarantee that these missions will be
                delivered unchanged.
              </Text>
            </>
          ) : (
            <Empty
              icon="calendar"
              title="No future missions published"
              detail="Riot has not scheduled any later weekly missions yet."
            />
          )}
        </>
      )}

      {!progression.dailyTicket ? (
        <Text style={S.small}>
          Daily checkpoints are unavailable until Riot returns today's ticket.
        </Text>
      ) : null}
    </View>
  );
}

export function MissionsPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { S } = useTheme();
  return (
    <ModalPage>
      <ModalHeader
        eyebrow="SEASON"
        title="Missions"
        closeLabel="Back from missions"
        onClose={onBack}
      />
      <ScrollView contentContainerStyle={[S.content, { paddingBottom: 32 }]}>
        <Resource title="Missions" section={model.snapshot?.progression}>
          {(progression) => <MissionsView progression={progression} catalog={model.catalog} />}
        </Resource>
      </ScrollView>
    </ModalPage>
  );
}
export { renderDirective };
