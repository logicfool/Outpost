import React, { useMemo, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import type { AppModel } from '../state/useApp';
import type { CatalogItem } from '../core/types';
import { Image } from './CachedImage';
import { ModalHeader, ModalPage, Tabs } from './components';
import { useTheme } from './theme';

const KEY: Record<string, string> = {
  Grenade: 'C',
  Ability1: 'Q',
  Ability2: 'E',
  Ultimate: 'X',
  Passive: 'Passive',
};

function AgentCard({ agent }: { agent: CatalogItem }) {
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
        renderItem={({ item }) => <AgentCard agent={item} />}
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
            <Text style={S.small}>
              Roles, abilities, and ability hotkeys from public VALORANT agent metadata.
            </Text>
          </View>
        }
      />
    </ModalPage>
  );
}
