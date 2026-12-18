import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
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

function WeaponCard({
  weapon,
  comparing,
  onCompare,
}: {
  weapon: WeaponMetadata;
  comparing: boolean;
  onCompare(): void;
}) {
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${comparing ? 'Remove' : 'Compare'} ${weapon.name}`}
          accessibilityState={{ selected: comparing }}
          onPress={onCompare}
          style={{
            paddingHorizontal: 10,
            paddingVertical: 8,
            borderRadius: 10,
            backgroundColor: comparing ? `${C.accent}22` : C.raised,
          }}
        >
          <Text style={[S.small, { color: comparing ? C.accent : C.ink, fontWeight: '800' }]}>
            {comparing ? 'Selected' : 'Compare'}
          </Text>
        </Pressable>
      </View>
      {(weapon.fireRate != null || weapon.magazineSize != null || weapon.reloadTimeSeconds != null ||
        weapon.equipTimeSeconds != null || weapon.wallPenetration) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
          {weapon.fireRate != null && <Spec value={numberText(weapon.fireRate)} label="ROUNDS/SEC" />}
          {weapon.magazineSize != null && <Spec value={numberText(weapon.magazineSize)} label="MAGAZINE" />}
          {weapon.reloadTimeSeconds != null && <Spec value={numberText(weapon.reloadTimeSeconds)} label="RELOAD SEC" />}
          {weapon.equipTimeSeconds != null && <Spec value={numberText(weapon.equipTimeSeconds)} label="EQUIP SEC" />}
          {weapon.wallPenetration && <Spec value={weapon.wallPenetration} label="WALL PEN" />}
        </View>
      )}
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

function firstRange(weapon: WeaponMetadata) {
  return weapon.damageRanges?.[0];
}
function penetrationRank(value?: string) {
  return value?.toLowerCase() === 'high'
    ? 3
    : value?.toLowerCase() === 'medium'
      ? 2
      : value?.toLowerCase() === 'low'
        ? 1
        : undefined;
}
function compareRow(
  label: string,
  a: number | undefined,
  b: number | undefined,
  higherBetter = true,
) {
  const better =
    a === undefined || b === undefined || a === b
      ? 'tie'
      : higherBetter
        ? a > b
          ? 'a'
          : 'b'
        : a < b
          ? 'a'
          : 'b';
  return { label, a, b, better };
}
function ComparisonCard({
  a,
  b,
  onClear,
}: {
  a: WeaponMetadata;
  b: WeaponMetadata;
  onClear(): void;
}) {
  const { C, S } = useTheme();
  const rows = [
    compareRow('COST', a.cost, b.cost, false),
    compareRow('ROUNDS/SEC', a.fireRate, b.fireRate),
    compareRow('MAGAZINE', a.magazineSize, b.magazineSize),
    compareRow('RELOAD SEC', a.reloadTimeSeconds, b.reloadTimeSeconds, false),
    compareRow('EQUIP SEC', a.equipTimeSeconds, b.equipTimeSeconds, false),
    compareRow('WALL PEN', penetrationRank(a.wallPenetration), penetrationRank(b.wallPenetration)),
    compareRow('CLOSE HEAD', firstRange(a)?.head, firstRange(b)?.head),
    compareRow('CLOSE BODY', firstRange(a)?.body, firstRange(b)?.body),
  ];
  const wins = (side: 'a' | 'b') => rows.filter((row) => row.better === side).length;
  return (
    <View style={[S.card, { gap: 12 }]} testID="weapon-comparison">
      <View style={S.between}>
        <View style={{ flex: 1 }}>
          <Text style={S.h2}>Weapon comparison</Text>
          <Text style={S.small}>
            Winner is highlighted per stat; lower cost/reload/equip is better.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear weapon comparison"
          onPress={onClear}
          style={{ padding: 8 }}
        >
          <Text style={[S.small, { color: C.accent, fontWeight: '800' }]}>Clear</Text>
        </Pressable>
      </View>
      <View style={S.between}>
        <Text
          style={[S.h3, { flex: 1, color: wins('a') >= wins('b') ? C.mint : C.ink }]}
          numberOfLines={1}
        >
          {a.name} · {wins('a')}
        </Text>
        <Text
          style={[
            S.h3,
            { flex: 1, textAlign: 'right', color: wins('b') >= wins('a') ? C.mint : C.ink },
          ]}
          numberOfLines={1}
        >
          {wins('b')} · {b.name}
        </Text>
      </View>
      {rows.map((row) => (
        <View key={row.label} style={S.between}>
          <Text
            style={[
              S.h3,
              {
                width: 72,
                color: row.better === 'a' ? C.mint : C.ink,
                fontVariant: ['tabular-nums'],
              },
            ]}
          >
            {row.a === undefined
              ? '-'
              : row.label === 'WALL PEN'
                ? row.a === 3
                  ? 'High'
                  : row.a === 2
                    ? 'Medium'
                    : 'Low'
                : numberText(row.a)}
          </Text>
          <Text
            style={[S.small, { flex: 1, textAlign: 'center', fontSize: 10, letterSpacing: 0.6 }]}
          >
            {row.label}
          </Text>
          <Text
            style={[
              S.h3,
              {
                width: 72,
                textAlign: 'right',
                color: row.better === 'b' ? C.mint : C.ink,
                fontVariant: ['tabular-nums'],
              },
            ]}
          >
            {row.b === undefined
              ? '-'
              : row.label === 'WALL PEN'
                ? row.b === 3
                  ? 'High'
                  : row.b === 2
                    ? 'Medium'
                    : 'Low'
                : numberText(row.b)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function WeaponsPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme(),
    [query, setQuery] = useState(''),
    [category, setCategory] = useState('all'),
    [compareIds, setCompareIds] = useState<string[]>([]);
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
    ),
    comparePair = compareIds
      .map((id) => weapons.find((weapon) => weapon.id === id))
      .filter((weapon): weapon is WeaponMetadata => !!weapon);
  const toggleCompare = (id: string) =>
    setCompareIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current.slice(-1), id],
    );
  return (
    <ModalPage>
      <ModalHeader title="Weapon intel" closeLabel="Back from weapon intel" onClose={onBack} />
      <FlatList
        data={shown}
        keyExtractor={(weapon) => weapon.id}
        renderItem={({ item }) => (
          <WeaponCard
            weapon={item}
            comparing={compareIds.includes(item.id)}
            onCompare={() => toggleCompare(item.id)}
          />
        )}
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
            {comparePair.length === 2 && (
              <ComparisonCard
                a={comparePair[0]!}
                b={comparePair[1]!}
                onClear={() => setCompareIds([])}
              />
            )}
          </View>
        }
      />
    </ModalPage>
  );
}
