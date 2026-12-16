import React, { useMemo, useState } from 'react';
import { FlatList, Text, TextInput, View } from 'react-native';
import type { AppModel } from '../state/useApp';
import type { WeaponMetadata } from '../core/matchTypes';
import { Image } from './CachedImage';
import { ModalHeader, ModalPage, Tabs } from './components';
import { useTheme } from './theme';

const numberText = (value?: number) =>
  value === undefined ? '-' : Number.isInteger(value) ? String(value) : value.toFixed(1);

function Spec({ value, label }: { value: string; label: string }) {
  const { C, S } = useTheme();
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '28%',
        minWidth: 82,
        backgroundColor: C.background,
        borderRadius: 10,
        paddingVertical: 8,
        alignItems: 'center',
      }}
    >
      <Text style={S.h3}>{value}</Text>
      <Text style={[S.small, { fontSize: 9, letterSpacing: 0.6 }]}>{label}</Text>
    </View>
  );
}

function WeaponCard({ weapon }: { weapon: WeaponMetadata }) {
  const { C, S } = useTheme();
  return (
    <View style={[S.card, { marginBottom: 12 }]} testID={`weapon-${weapon.name}`}>
      <View style={S.row}>
        <View
          style={{
            width: 104,
            height: 52,
            borderRadius: 12,
            backgroundColor: C.background,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {weapon.image ? (
            <Image
              source={{ uri: weapon.image }}
              style={{ width: 92, height: 42 }}
              contentFit="contain"
            />
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={S.h2}>{weapon.name}</Text>
          <Text style={S.small}>
            {[
              weapon.category,
              weapon.cost !== undefined ? `${weapon.cost.toLocaleString()} credits` : undefined,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        <Spec value={numberText(weapon.fireRate)} label="ROUNDS/SEC" />
        <Spec value={numberText(weapon.magazineSize)} label="MAGAZINE" />
        <Spec value={numberText(weapon.reloadTimeSeconds)} label="RELOAD SEC" />
        <Spec value={numberText(weapon.equipTimeSeconds)} label="EQUIP SEC" />
        <Spec value={weapon.wallPenetration ?? '-'} label="WALL PEN" />
      </View>
      {!!weapon.damageRanges?.length && (
        <View style={{ gap: 7 }}>
          <View style={S.between}>
            <Text style={[S.small, { flex: 1 }]}>RANGE</Text>
            <Text style={[S.small, { width: 52, textAlign: 'right' }]}>HEAD</Text>
            <Text style={[S.small, { width: 52, textAlign: 'right' }]}>BODY</Text>
            <Text style={[S.small, { width: 52, textAlign: 'right' }]}>LEG</Text>
          </View>
          {weapon.damageRanges.map((range) => (
            <View key={`${range.startMeters}-${range.endMeters}`} style={S.between}>
              <Text style={[S.body, { flex: 1 }]}>
                {numberText(range.startMeters)}–{numberText(range.endMeters)}m
              </Text>
              <Text style={[S.h3, { width: 52, textAlign: 'right', color: C.accent }]}>
                {numberText(range.head)}
              </Text>
              <Text style={[S.h3, { width: 52, textAlign: 'right' }]}>
                {numberText(range.body)}
              </Text>
              <Text style={[S.h3, { width: 52, textAlign: 'right' }]}>{numberText(range.leg)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function WeaponsPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme(),
    [query, setQuery] = useState(''),
    [category, setCategory] = useState('all');
  const weapons = useMemo(
    () =>
      Object.values(model.catalog.weapons ?? {}).sort(
        (a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.name.localeCompare(b.name),
      ),
    [model.catalog.weapons],
  );
  const categories = useMemo(
    () => [...new Set(weapons.map((weapon) => weapon.category).filter(Boolean))].sort() as string[],
    [weapons],
  );
  const search = query.trim().toLowerCase(),
    shown = weapons.filter(
      (weapon) =>
        (category === 'all' || weapon.category === category) &&
        (!search || weapon.name.toLowerCase().includes(search)),
    );
  return (
    <ModalPage>
      <ModalHeader title="Weapon intel" closeLabel="Back from weapon intel" onClose={onBack} />
      <FlatList
        data={shown}
        keyExtractor={(weapon) => weapon.id}
        renderItem={({ item }) => <WeaponCard weapon={item} />}
        contentContainerStyle={[S.content, { paddingBottom: 28 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={5}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 14 }}>
            <TextInput
              accessibilityLabel="Search weapons"
              placeholder="Search weapons"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              style={S.input}
              placeholderTextColor={C.subtle}
            />
            <Tabs
              value={category}
              onChange={setCategory}
              items={[
                { id: 'all', label: 'All' },
                ...categories.map((name) => ({ id: name, label: name })),
              ]}
            />
            <Text style={S.small}>
              Costs, handling, wall penetration, and damage drop-off from public VALORANT weapon
              metadata.
            </Text>
          </View>
        }
      />
    </ModalPage>
  );
}
