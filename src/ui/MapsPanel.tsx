import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { MapMetadata } from '../core/matchTypes';
import { mapPoint } from '../core/matchAnalysis';
import { Image } from './CachedImage';
import { ModalHeader, ModalPage } from './components';
import { useTheme } from './theme';

function groupColor(name: string | undefined, C: ReturnType<typeof useTheme>['C']) {
  if (name === 'A') return C.accent;
  if (name === 'B') return C.mint;
  if (name === 'Mid') return C.violet;
  return C.blue;
}

function MapCard({ map }: { map: MapMetadata }) {
  const { C, S } = useTheme(),
    [open, setOpen] = useState(false);
  const groups = useMemo(() => {
    const grouped = new Map<string, Set<string>>();
    for (const callout of map.callouts ?? []) {
      const key = callout.superRegionName || 'Other',
        names = grouped.get(key) ?? new Set<string>();
      names.add(callout.regionName);
      grouped.set(key, names);
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [map.callouts]);
  return (
    <View style={[S.card, { marginBottom: 12, gap: 12 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${open ? 'Hide' : 'Show'} ${map.name} callouts`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={S.row}
      >
        <View
          style={{
            width: 82,
            height: 52,
            borderRadius: 12,
            overflow: 'hidden',
            backgroundColor: C.background,
          }}
        >
          {map.image || map.listImage ? (
            <Image
              source={{ uri: map.image ?? map.listImage }}
              style={{ width: 82, height: 52 }}
              contentFit="cover"
            />
          ) : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={S.h2}>{map.name}</Text>
          <Text style={S.small}>
            {map.callouts?.length ? `${map.callouts.length} callouts` : 'Callouts unavailable'}
          </Text>
        </View>
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={19} color={C.subtle} />
      </Pressable>
      {open && (
        <View style={{ gap: 12 }}>
          {map.minimap ? (
            <View
              testID={`map-callouts-${map.name}`}
              style={{
                width: '100%',
                aspectRatio: 1,
                borderRadius: 16,
                overflow: 'hidden',
                backgroundColor: C.background,
              }}
            >
              <Image
                source={{ uri: map.minimap }}
                style={{ width: '100%', height: '100%' }}
                contentFit="contain"
              />
              {(map.callouts ?? []).map((callout, index) => {
                const point = mapPoint(callout.location, map);
                // Some upstream spawn coordinates use a different local space and are visually misleading.
                if (!point || callout.regionName.toLowerCase() === 'spawn') return null;
                return (
                  <View
                    key={`${callout.superRegionName}:${callout.regionName}:${index}`}
                    style={{
                      position: 'absolute',
                      left: `${point.x * 100}%` as `${number}%`,
                      top: `${point.y * 100}%` as `${number}%`,
                      width: 7,
                      height: 7,
                      marginLeft: -3.5,
                      marginTop: -3.5,
                      borderRadius: 5,
                      backgroundColor: groupColor(callout.superRegionName, C),
                      borderWidth: 1,
                      borderColor: C.background,
                    }}
                  />
                );
              })}
            </View>
          ) : null}
          <View style={{ gap: 10 }}>
            {groups.map(([region, names]) => (
              <View key={region} style={{ gap: 2 }}>
                <Text style={[S.h3, { color: groupColor(region, C) }]}>{region}</Text>
                <Text style={S.small}>{[...names].join(' · ')}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

export function MapsPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme(),
    [query, setQuery] = useState('');
  const maps = useMemo(() => {
    const unique = new Map<string, MapMetadata>();
    for (const map of Object.values(model.catalog.maps ?? {}))
      if (!unique.has(map.name)) unique.set(map.name, map);
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [model.catalog.maps]);
  const search = query.trim().toLowerCase(),
    shown = maps.filter(
      (map) =>
        !search ||
        map.name.toLowerCase().includes(search) ||
        map.callouts?.some((callout) => callout.regionName.toLowerCase().includes(search)),
    );
  return (
    <ModalPage>
      <ModalHeader title="Map intel" closeLabel="Back from map intel" onClose={onBack} />
      <FlatList
        data={shown}
        keyExtractor={(map) => map.name}
        renderItem={({ item }) => <MapCard map={item} />}
        contentContainerStyle={[S.content, { paddingBottom: 28 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={5}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 14 }}>
            <TextInput
              accessibilityLabel="Search maps and callouts"
              placeholder="Search maps or callouts"
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              style={S.input}
              placeholderTextColor={C.subtle}
            />
            <Text style={S.small}>
              Expand a map for minimap callout positions grouped by site and side.
            </Text>
          </View>
        }
      />
    </ModalPage>
  );
}
