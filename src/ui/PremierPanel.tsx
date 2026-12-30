import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { PremierOverview, PremierSeasonMeta } from '../core/premier';
import { premierWinRate } from '../core/premier';
import { hasPlayerName } from '../core/playerNames';
import { safeError } from '../core/validation';
import { Badge, Button, Empty, ModalHeader, ModalPage } from './components';
import { PlayerAvatar } from './PlayerAvatar';
import { Image } from './CachedImage';
import { Skeleton } from './Skeleton';
import type { Navigate } from './explorerTypes';
import { useNavInset } from './NavInsets';
import { useTheme } from './theme';

function Metric({ label, value, color }: { label: string; value: string; color?: string }) {
  const { C, S } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        flexBasis: '47%',
        minWidth: 112,
        borderRadius: 13,
        backgroundColor: C.background,
        padding: 10,
        gap: 2,
      }}
    >
      <Text style={[S.small, { fontSize: 10, letterSpacing: 0.6 }]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[S.h3, { color: color ?? C.ink, fontVariant: ['tabular-nums'] }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}
function outcomeColor(outcome: string | undefined, C: ReturnType<typeof useTheme>['C']) {
  if (outcome === 'win') return C.mint;
  if (outcome === 'loss') return C.danger;
  return C.subtle;
}
const dateLabel = (at: number, time = false) => {
  const date = new Date(at);
  const day = date.toLocaleDateString(undefined, {
    weekday: time ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
  });
  return time
    ? `${day} · ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
    : day;
};
function requirementColor(met: boolean | undefined, C: ReturnType<typeof useTheme>['C']) {
  return met === true ? C.mint : met === false ? C.danger : C.subtle;
}
function Requirement({
  label,
  detail,
  met,
}: {
  label: string;
  detail: string;
  met?: boolean;
}) {
  const { C, S } = useTheme();
  return (
    <View style={[S.row, { paddingVertical: 7, alignItems: 'flex-start' }]}>
      <Feather
        name={met === true ? 'check-circle' : met === false ? 'x-circle' : 'minus-circle'}
        size={17}
        color={requirementColor(met, C)}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={S.h3}>{label}</Text>
        <Text style={S.small}>{detail}</Text>
      </View>
    </View>
  );
}
function seasonWindows(season: PremierSeasonMeta, now: number) {
  return season.events
    .flatMap((event) => {
      const direct =
        event.start && (event.end ?? event.start) >= now - 3600000
          ? [{ start: event.start, end: event.end }]
          : [];
      return [...event.windows, ...direct].map((window) => ({
        type: event.type,
        pointsRequired: event.pointsRequired,
        start: window.start,
        end: window.end,
      }));
    })
    .filter((window) => (window.end ?? window.start) >= now - 3600000)
    .sort((a, b) => a.start - b.start)
    .slice(0, 3);
}
function premierIconUri(data: PremierOverview) {
  if (!data.icon || !/^[a-f0-9-]{32,36}$/i.test(data.icon)) return;
  const hex = (value: string | undefined, fallback: string) =>
    (value ?? fallback).replace('#', '').slice(0, 6).toLowerCase();
  return `https://cdn.henrikdev.xyz/valorant/v1/premier/team-icon/${encodeURIComponent(data.icon)}?primary=${hex(data.primaryColor, 'ff4655')}&secondary=${hex(data.secondaryColor, '111827')}&tertiary=${hex(data.tertiaryColor, 'ffffff')}`;
}
function TeamEmblem({ data }: { data: PremierOverview }) {
  const { C, S } = useTheme(),
    uri = premierIconUri(data),
    [failedUri, setFailedUri] = useState<string>(),
    failed = !!uri && failedUri === uri;
  return (
    <View
      testID="premier-team-emblem"
      style={{
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: data.primaryColor ?? C.accent,
        borderWidth: 3,
        borderColor: data.secondaryColor ?? C.raised,
      }}
    >
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: 58, height: 58 }}
          contentFit="cover"
          transition={0}
          accessibilityLabel={`${data.name ?? 'Premier team'} emblem`}
          onError={() => setFailedUri(uri)}
        />
      ) : (
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.28)',
          }}
        >
          <Text style={[S.h2, { color: '#FFFFFF' }]}>
            {(data.tag ?? data.name ?? 'P').slice(0, 2).toUpperCase()}
          </Text>
        </View>
      )}
    </View>
  );
}
function EligibilityCard({ data }: { data: PremierOverview }) {
  const { C, S } = useTheme();
  const eligibility = data.eligibility;
  if (!eligibility) return null;
  const verified = eligibility.accountVerified,
    placements = eligibility.placementsComplete,
    limitOpen = eligibility.matchLimitReached === undefined ? undefined : !eligibility.matchLimitReached,
    rostered = eligibility.onRoster ?? Boolean(data.rosterId);
  return (
    <View style={[S.card, { gap: 4 }]} testID="premier-eligibility">
      <Text style={S.h2}>Premier requirements</Text>
      <Requirement
        label="Verify the account"
        detail="Riot requires account verification before Premier enrollment."
        met={verified}
      />
      <Requirement
        label="Finish ranked placements"
        detail="Complete the required competitive placements for the current stage."
        met={placements}
      />
      <Requirement
        label="Stay below the weekly match limit"
        detail="A reached weekly Premier limit temporarily blocks more league matches."
        met={limitOpen}
      />
      <Requirement
        label="Join a Premier roster"
        detail="You need a roster invitation before playing Premier."
        met={rostered}
      />
      {eligibility.restrictions.length ? (
        <Text style={[S.small, { color: C.danger, marginTop: 4 }]}>
          Additional Riot restriction: {eligibility.restrictions.join(', ')}
        </Text>
      ) : null}
    </View>
  );
}
function SeasonCard({ data }: { data: PremierOverview }) {
  const { C, S } = useTheme();
  const season = data.activeSeason;
  if (!season) return null;
  const now = Date.now(),
    windows = seasonWindows(season, now),
    division = season.divisions.find((entry) => entry.division === data.season?.division);
  return (
    <View style={[S.card, { gap: 10 }]} testID="premier-season-card">
      <View style={S.between}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={S.h2}>{season.name ?? 'Current Premier season'}</Text>
          <Text style={S.small}>
            {season.end ? `Ends ${dateLabel(season.end)}` : 'Season end unavailable'}
            {division?.name ? ` · ${division.name}` : ''}
          </Text>
        </View>
        {season.championshipPointRequirement ? (
          <Badge text={`${season.championshipPointRequirement} CHAMP PTS`} color={C.accent} />
        ) : null}
      </View>
      {season.enrollmentEnd && season.enrollmentEnd > now ? (
        <Text style={S.small}>Enrollment closes {dateLabel(season.enrollmentEnd, true)}</Text>
      ) : null}
      {windows.length ? (
        <View style={{ gap: 7 }}>
          <Text style={[S.small, { fontWeight: '700', letterSpacing: 0.5 }]}>UPCOMING WINDOWS</Text>
          {windows.map((window) => (
            <View key={`${window.type}-${window.start}`} style={S.row}>
              <Feather
                name={window.type === 'TOURNAMENT' ? 'award' : 'calendar'}
                size={16}
                color={window.type === 'TOURNAMENT' ? C.gold : C.accent}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={S.h3}>
                  {window.type === 'LEAGUE'
                    ? 'League match'
                    : window.type === 'TOURNAMENT'
                      ? 'Tournament'
                      : window.type}
                </Text>
                <Text style={S.small}>
                  {dateLabel(window.start, true)}
                  {window.end ? ` - ${new Date(window.end).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}
                </Text>
              </View>
              {window.pointsRequired ? <Badge text={`${window.pointsRequired}+ PTS`} color={C.subtle} /> : null}
            </View>
          ))}
        </View>
      ) : (
        <Text style={S.small}>No upcoming league windows are currently published.</Text>
      )}
    </View>
  );
}
function CrestCard({ data }: { data: PremierOverview }) {
  const { C, S } = useTheme();
  if (!data.crests.length) return null;
  return (
    <View style={{ gap: 8 }} testID="premier-crests">
      <Text style={S.h2}>Your crests</Text>
      {data.crests.slice(0, 5).map((crest) => (
        <View key={crest.seasonId} style={[S.card, S.row, { paddingVertical: 12 }]}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: crest.crest && crest.crest !== 'NONE' ? `${C.gold}22` : C.raised,
              borderWidth: 1,
              borderColor: crest.crest && crest.crest !== 'NONE' ? C.gold : C.border,
            }}
          >
            <Feather
              name="shield"
              size={18}
              color={crest.crest && crest.crest !== 'NONE' ? C.gold : C.subtle}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={S.h3} numberOfLines={1}>
              {crest.rosterName ?? 'Premier roster'}
              {crest.rosterTag ? ` #${crest.rosterTag}` : ''}
            </Text>
            <Text style={S.small} numberOfLines={1}>
              {crest.conference?.replaceAll('_', ' ') ?? 'Premier'}
              {crest.division ? ` · Division ${crest.division}` : ''}
              {crest.points !== undefined ? ` · ${crest.points} pts` : ''}
            </Text>
          </View>
          {crest.crest && crest.crest !== 'NONE' ? (
            <Badge text={crest.crest.replaceAll('_', ' ')} color={C.gold} />
          ) : null}
        </View>
      ))}
    </View>
  );
}
export function PremierPanel({
  model,
  onBack,
  onNavigate,
}: {
  model: AppModel;
  onBack(): void;
  onNavigate: Navigate;
}) {
  const { C, S } = useTheme(),
    bottom = useNavInset(),
    [state, setState] = useState<
      | { status: 'loading' }
      | { status: 'ready'; data: PremierOverview }
      | { status: 'error'; message: string }
    >({ status: 'loading' }),
    [refreshing, setRefreshing] = useState(false);
  const load = useCallback(
    async (fresh = false) => {
      if (fresh) setRefreshing(true);
      else setState({ status: 'loading' });
      try {
        const data = await model.premier(fresh);
        setState({ status: 'ready', data });
      } catch (reason) {
        setState({ status: 'error', message: safeError(reason).message });
      } finally {
        setRefreshing(false);
      }
    },
    [model.premier],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const data = state.status === 'ready' ? state.data : undefined,
    season = data?.season,
    losses = season ? Math.max(0, season.gamesPlayed - season.wins) : 0,
    winRate = premierWinRate(season),
    divisionName = data?.activeSeason?.divisions.find(
      (division) => division.division === season?.division,
    )?.name;
  return (
    <ModalPage>
      <ModalHeader title="Premier" closeLabel="Back from Premier" onClose={onBack} />
      <ScrollView
        contentContainerStyle={[S.content, { paddingBottom: bottom + 24 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={C.accent}
          />
        }
      >
        {state.status === 'loading' ? (
          <Skeleton kind="row" count={4} label="Loading Premier roster" />
        ) : state.status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Empty title="Premier unavailable" detail={state.message} icon="alert-circle" />
            <Button title="Try again" onPress={() => void load(true)} />
          </View>
        ) : !data ? null : (
          <View style={{ gap: 14 }}>
            {!data.rosterId ? (
              <Empty
                title="No Premier roster"
                detail="This account is not currently enrolled in a Premier team. Requirements and season windows are below."
                icon="shield"
              />
            ) : (
              <>
                <View style={[S.card, { gap: 14 }]} testID="premier-team-card">
                  <View style={S.row}>
                    <TeamEmblem data={data} />
                    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                      <Text style={S.h2} numberOfLines={1}>
                        {data.name ?? 'Premier roster'}
                      </Text>
                      <Text style={S.small}>
                        {data.tag ? `#${data.tag}` : 'Premier team'} ·{' '}
                        {season?.conference?.replaceAll('_', ' ') ?? 'Conference unavailable'}
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {season?.enrolled ? <Badge text="ENROLLED" color={C.accent} /> : null}
                        {season?.division ? (
                          <Badge
                            text={(divisionName ?? `DIVISION ${season.division}`).toUpperCase()}
                            color={C.subtle}
                          />
                        ) : null}
                        {season?.provisional ? <Badge text="PROVISIONAL" color={C.subtle} /> : null}
                        {season?.crest && season.crest !== 'NONE' ? (
                          <Badge text={season.crest.replaceAll('_', ' ')} color={C.gold} />
                        ) : null}
                      </View>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Metric label="POINTS" value={String(season?.points ?? 0)} color={C.accent} />
                    <Metric label="RECORD" value={`${season?.wins ?? 0}W - ${losses}L`} />
                    <Metric label="WIN RATE" value={winRate === undefined ? '-' : `${winRate}%`} />
                    <Metric
                      label="ROUNDS"
                      value={
                        season?.roundsPlayed
                          ? `${Math.round((season.roundWins / season.roundsPlayed) * 100)}%`
                          : '-'
                      }
                    />
                  </View>
                </View>
                <View style={{ gap: 8 }}>
                  <Text style={S.h2}>Roster</Text>
                  <View style={{ backgroundColor: C.surface, borderRadius: 20, overflow: 'hidden' }}>
                    {data.members.map((member, index) => {
                      const named = hasPlayerName(member.name);
                      return (
                        <Pressable
                          key={member.subject}
                          accessibilityRole="button"
                          accessibilityLabel={
                            named ? `View ${member.name} profile` : `${member.name} profile unavailable`
                          }
                          disabled={!named}
                          onPress={() => named && onNavigate({ type: 'player', player: member })}
                          style={{
                            minHeight: 56,
                            paddingHorizontal: 15,
                            paddingVertical: 11,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 11,
                            borderBottomWidth: index === data.members.length - 1 ? 0 : 0.5,
                            borderBottomColor: C.border,
                          }}
                        >
                          <PlayerAvatar card={member.card} catalog={model.catalog} size={38} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={S.h3} numberOfLines={1}>
                              {member.name}
                            </Text>
                            {member.tag ? <Text style={S.small}>#{member.tag}</Text> : null}
                          </View>
                          {member.role === 'OWNER' ? <Badge text="OWNER" color={C.accent} /> : null}
                          {named ? <Feather name="chevron-right" size={17} color={C.subtle} /> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            )}
            <EligibilityCard data={data} />
            <SeasonCard data={data} />
            <CrestCard data={data} />
            {data.rosterId ? (
              <>
                <View style={{ gap: 8 }}>
                  <Text style={S.h2}>Premier matches</Text>
                  {data.matches.length ? (
                    data.matches.map((match) => (
                      <Pressable
                        key={match.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Open Premier match from ${dateLabel(match.startedAt)}`}
                        onPress={() => onNavigate({ type: 'match', id: match.id })}
                        style={[S.card, S.row, { marginBottom: 2, paddingVertical: 12 }]}
                      >
                        <View
                          style={{
                            width: 8,
                            height: 42,
                            borderRadius: 5,
                            backgroundColor: outcomeColor(match.outcome, C),
                          }}
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={S.h3}>
                            {match.outcome === 'win'
                              ? 'Win'
                              : match.outcome === 'loss'
                                ? 'Loss'
                                : 'League match'}
                          </Text>
                          <Text style={S.small}>
                            {dateLabel(match.startedAt)}
                            {match.pointsBefore !== undefined && match.pointsAfter !== undefined
                              ? ` · ${match.pointsBefore} → ${match.pointsAfter} pts`
                              : ''}
                          </Text>
                        </View>
                        {match.pointsEarned !== undefined ? (
                          <Text style={[S.h3, { color: C.ink, fontVariant: ['tabular-nums'] }]}>
                            {match.pointsEarned >= 0 ? '+' : ''}
                            {match.pointsEarned}
                          </Text>
                        ) : null}
                        <Feather name="chevron-right" size={17} color={C.subtle} />
                      </Pressable>
                    ))
                  ) : (
                    <Empty
                      title="No Premier matches"
                      detail="League matches will appear here after your roster plays."
                      icon="calendar"
                    />
                  )}
                </View>
                {data.tournaments.length ? (
                  <View style={{ gap: 8 }}>
                    <Text style={S.h2}>Tournaments</Text>
                    {data.tournaments.map((tournament) => (
                      <View key={tournament.id} style={[S.card, S.row, { paddingVertical: 12 }]}>
                        <Feather name="target" size={20} color={C.accent} />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={S.h3}>
                            {tournament.placement ? `#${tournament.placement} placement` : 'Tournament'}
                          </Text>
                          <Text style={S.small}>
                            {tournament.startedAt ? dateLabel(tournament.startedAt) : 'Date unavailable'}
                          </Text>
                        </View>
                        {tournament.pointsEarned !== undefined ? (
                          <Text style={S.h3}>+{tournament.pointsEarned}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </>
            ) : null}
          </View>
        )}
      </ScrollView>
    </ModalPage>
  );
}
