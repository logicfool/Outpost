import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { AppModel } from '../state/useApp';
import type { CatalogItem } from '../core/types';
import { Image } from './CachedImage';
import { Badge, ModalHeader, ModalPage, ProgressBar, Tabs } from './components';
import { useTheme } from './theme';
import { agentMasteryRows, type AgentMasteryProgress, type MasteryReward } from '../core/agentMastery';

const KEY: Record<string, string> = {
  Grenade: 'C',
  Ability1: 'Q',
  Ability2: 'E',
  Ultimate: 'X',
  Passive: 'Passive',
};

function rewardTypeLabel(reward: MasteryReward): string {
  return (
    {
      playerCard: 'Player card',
      playerTitle: 'Title',
      skin: 'Skin',
      spray: 'Spray',
      buddy: 'Buddy',
      stat: 'Agent ID stat',
      phrase: 'Voice line',
      background: 'Agent ID background',
      border: 'Agent ID frame',
      pose: 'Pose',
    }[reward.type] ?? 'Reward'
  );
}
function MasterySection({
  mastery,
  ownedRewardIds,
}: {
  mastery?: AgentMasteryProgress;
  ownedRewardIds: ReadonlySet<string>;
}) {
  const { C, S } = useTheme(),
    [expanded, setExpanded] = useState(false);
  if (!mastery) return null;
  const definition = mastery.definition,
    hasProgress = mastery.progressIntoMp !== undefined && mastery.progressNeededMp !== undefined,
    lifetimeMaxed = definition ? mastery.lifetimeLevel >= definition.maxLevel : false,
    portraitLevel = Math.max(mastery.actLevel, mastery.previousActLevel);
  return (
    <View
      style={{
        gap: 10,
        borderRadius: 14,
        padding: 12,
        backgroundColor: `${C.accent}0D`,
      }}
    >
      <View style={S.between}>
        <Text style={[S.small, { fontSize: 10, letterSpacing: 0.8 }]}>AGENT MASTERY</Text>
        <Badge
          text={mastery.owned ? 'AGENT UNLOCKED' : 'AGENT LOCKED'}
          color={mastery.owned ? C.mint : C.subtle}
        />
      </View>
      <View style={[S.row, { gap: 12 }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={S.h3}>Act level {mastery.actLevel}</Text>
          <ProgressBar
            value={hasProgress ? mastery.progressIntoMp! : lifetimeMaxed ? 1 : 0}
            max={hasProgress ? mastery.progressNeededMp! : 1}
          />
          <Text style={S.small}>
            {hasProgress
              ? `${mastery.progressIntoMp!.toLocaleString()} / ${mastery.progressNeededMp!.toLocaleString()} MP to act level ${mastery.nextActLevel}`
              : mastery.progressMismatch
                ? `${mastery.points.toLocaleString()} MP reported · level progress unavailable`
                : mastery.actLevel >= 10
                  ? 'Main portrait track complete · overleveling available'
                  : `${mastery.points.toLocaleString()} MP this act`}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={S.h3}>Lifetime level {mastery.lifetimeLevel}</Text>
          <ProgressBar
            value={lifetimeMaxed ? 1 : hasProgress ? mastery.progressIntoMp! : 0}
            max={lifetimeMaxed ? 1 : hasProgress ? mastery.progressNeededMp! : 1}
          />
          <Text style={S.small}>
            {lifetimeMaxed
              ? 'Lifetime reward track fully unlocked'
              : `Next lifetime level with the next act level · previous act ${mastery.previousActLevel}`}
          </Text>
        </View>
      </View>
      <View style={[S.row, { gap: 6, flexWrap: 'wrap' }]}>
        {[4, 7, 10].map((level) => (
          <Badge
            key={level}
            text={`LVL ${level} PORTRAIT`}
            color={portraitLevel >= level ? C.gold : C.subtle}
          />
        ))}
      </View>
      {mastery.legacyLevel !== undefined && (
        <Text style={S.small}>
          Legacy agent contract tier {mastery.legacyLevel}
          {mastery.legacyXp ? ` · ${mastery.legacyXp.toLocaleString()} XP in tier` : ''}; unlocked gear is kept.
        </Text>
      )}
      {definition ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${expanded ? 'Hide' : 'View'} ${mastery.agent.name} mastery reward track`}
            onPress={() => setExpanded(!expanded)}
            style={[S.row, { justifyContent: 'space-between' }]}
          >
            <Text style={[S.h3, { color: C.accent }]}>
              {expanded ? 'Hide reward track' : 'View full reward track'}
            </Text>
            <Text style={S.small}>
              {definition.totalCost?.toLocaleString() ?? '—'} KC total
            </Text>
          </Pressable>
          {expanded && (
            <View style={{ gap: 12 }}>
              {definition.levels.map((track) => {
                const available = mastery.lifetimeLevel >= track.level;
                return (
                  <View key={track.level} style={{ gap: 8 }}>
                    <View style={S.between}>
                      <Text style={S.h3}>Lifetime level {track.level}</Text>
                      <Text style={S.small}>
                        {available ? 'Available' : 'Locked'}
                        {track.cost ? ` · ${track.cost.toLocaleString()} KC` : ''}
                      </Text>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                      {track.rewards.map((reward) => {
                        const owned = ownedRewardIds.has(reward.id.toLowerCase());
                        return (
                          <View
                            key={`${track.level}:${reward.id}`}
                            style={{
                              width: 112,
                              minHeight: 128,
                              borderRadius: 12,
                              padding: 8,
                              gap: 5,
                              backgroundColor: owned
                                ? `${C.mint}16`
                                : available
                                  ? `${C.accent}12`
                                  : `${C.raised}66`,
                              opacity: available || owned ? 1 : 0.62,
                            }}
                          >
                            <View style={{ height: 50, alignItems: 'center', justifyContent: 'center' }}>
                              {reward.image ? (
                                <Image
                                  source={{ uri: reward.image }}
                                  style={{ width: 48, height: 48, borderRadius: 8 }}
                                  contentFit="contain"
                                />
                              ) : (
                                <Text style={[S.h2, { color: C.accent }]}>ID</Text>
                              )}
                            </View>
                            <Text numberOfLines={2} style={[S.small, { color: C.ink, fontWeight: '600' }]}>
                              {reward.name}
                            </Text>
                            <Text numberOfLines={1} style={[S.small, { fontSize: 9 }]}>
                              {rewardTypeLabel(reward)}
                            </Text>
                            <Text numberOfLines={1} style={[S.small, { fontSize: 9, color: owned ? C.mint : C.subtle }]}>
                              {owned ? 'Owned' : reward.cost ? `${reward.cost.toLocaleString()} KC` : available ? 'Available' : 'Locked'}
                            </Text>
                          </View>
                        );
                      })}
                    </ScrollView>
                  </View>
                );
              })}
            </View>
          )}
        </>
      ) : (
        <Text style={S.small}>
          Mastery reward-track data is unavailable until game data refreshes.
        </Text>
      )}
    </View>
  );
}
function AgentCard({
  agent,
  mastery,
  ownedRewardIds,
}: {
  agent: CatalogItem;
  mastery?: AgentMasteryProgress;
  ownedRewardIds: ReadonlySet<string>;
}) {
  const { C, S } = useTheme();
  return (
    <View style={[S.card, { marginBottom: 12 }]} testID={`agent-${agent.name}`}>
      <View style={S.row}>
        <View
          style={{
            width: 58,
            height: 58,
            borderRadius: 16,
            backgroundColor: C.background,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {agent.image ? (
            <Image
              source={{ uri: agent.image }}
              style={{ width: 52, height: 52 }}
              contentFit="contain"
            />
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={S.h2}>{agent.name}</Text>
          <View style={[S.row, { gap: 6 }]}>
            {agent.roleIcon ? (
              <Image
                source={{ uri: agent.roleIcon }}
                style={{ width: 15, height: 15 }}
                contentFit="contain"
              />
            ) : null}
            <Text style={S.small}>{agent.role ?? 'Role unavailable'}</Text>
          </View>
        </View>
      </View>
      {!!agent.description && <Text style={S.body}>{agent.description}</Text>}
      {!!agent.abilities?.length && (
        <View style={{ gap: 10 }}>
          {agent.abilities.map((ability) => (
            <View
              key={`${ability.slot}:${ability.name}`}
              style={[S.row, { alignItems: 'flex-start' }]}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  backgroundColor: C.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {ability.icon ? (
                  <Image
                    source={{ uri: ability.icon }}
                    style={{ width: 29, height: 29 }}
                    contentFit="contain"
                  />
                ) : null}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={S.h3}>
                  <Text style={{ color: C.accent }}>{KEY[ability.slot] ?? ability.slot} · </Text>
                  {ability.name}
                </Text>
                {!!ability.description && <Text style={S.small}>{ability.description}</Text>}
              </View>
            </View>
          ))}
        </View>
      )}
      <MasterySection mastery={mastery} ownedRewardIds={ownedRewardIds} />
    </View>
  );
}

export function AgentsPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme(),
    [query, setQuery] = useState(''),
    [role, setRole] = useState('all');
  const agents = useMemo(
    () =>
      Object.values(model.catalog.items)
        .filter((item) => item.kind === 'agent')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [model.catalog.items],
  );
  const roles = useMemo(
    () => [...new Set(agents.map((agent) => agent.role).filter(Boolean))].sort() as string[],
    [agents],
  );
  const progression =
      model.snapshot?.progression.status === 'ready' ? model.snapshot.progression.data : undefined,
    collection =
      model.snapshot?.collection.status === 'ready' ? model.snapshot.collection.data : [];
  const masteryRows = useMemo(
      () => agentMasteryRows(model.catalog, progression, collection),
      [model.catalog, progression, collection],
    ),
    masteryByAgent = useMemo(
      () => new Map(masteryRows.map((row) => [row.agent.id.toLowerCase(), row])),
      [masteryRows],
    ),
    ownedRewardIds = useMemo(() => {
      const ids = new Set<string>();
      for (const item of collection) {
        ids.add(item.id.toLowerCase());
        ids.add(item.canonicalId.toLowerCase());
      }
      return ids;
    }, [collection]);
  const search = query.trim().toLowerCase(),
    shown = agents.filter(
      (agent) =>
        (role === 'all' || agent.role === role) &&
        (!search ||
          agent.name.toLowerCase().includes(search) ||
          agent.abilities?.some((ability) => ability.name.toLowerCase().includes(search))),
    );
  return (
    <ModalPage>
      <ModalHeader title="Agent intel" closeLabel="Back from agent intel" onClose={onBack} />
      <FlatList
        data={shown}
        keyExtractor={(agent) => agent.id}
        renderItem={({ item }) => (
          <AgentCard
            agent={item}
            mastery={masteryByAgent.get(item.id.toLowerCase())}
            ownedRewardIds={ownedRewardIds}
          />
        )}
        contentContainerStyle={[S.content, { paddingBottom: 28 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={3}
        maxToRenderPerBatch={4}
        windowSize={5}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 14 }}>
            <TextInput
              accessibilityLabel="Search agents and abilities"
              placeholder="Search agents or abilities"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              style={S.input}
              placeholderTextColor={C.subtle}
            />
            <Tabs
              value={role}
              onChange={setRole}
              items={[
                { id: 'all', label: 'All' },
                ...roles.map((name) => ({ id: name, label: name })),
              ]}
            />
          </View>
        }
      />
    </ModalPage>
  );
}
