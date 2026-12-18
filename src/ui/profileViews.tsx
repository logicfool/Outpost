import { cardArtworkCandidates } from '../core/playerCardArt';
import { ArtworkImage } from './ArtworkImage';
import { PlayerAvatar } from './PlayerAvatar';
import React, { useState } from 'react';
import { playerLabel } from '../core/playerNames';
import { hydrateItem } from '../core/catalog';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { Catalog } from '../core/types';
import type { PlayerRef } from '../core/playerTypes';
import { ProgressBar } from './components';
import { NavSurface } from './NavSurface';
import { useTheme } from './theme';

export function PlayerCover({
  player,
  catalog,
  xp,
  onEdit,
  ownId,
  note,
}: {
  player: PlayerRef;
  catalog: Catalog;
  xp?: number;
  onEdit?(): void;
  ownId?: string;
  note?: string;
}) {
  const { C, S } = useTheme();

  const card = player.card ? hydrateItem(catalog, player.card) : undefined;
  const title = player.title ? hydrateItem(catalog, player.title) : undefined;
  const candidates = cardArtworkCandidates(card, 'wide', catalog);
  const image = candidates[0];
  const [expanded, setExpanded] = useState(false);
  const you = player.subject === ownId;
  const name = ownId ? playerLabel(player, ownId) : player.hidden ? 'Hidden player' : player.name;
  return (
    <View
      style={{
        width: '100%',
        backgroundColor: C.surface,
        borderRadius: 20,
        overflow: 'hidden',
      }}
    >
      <Pressable
        accessibilityRole={card?.wallpaper ? 'button' : undefined}
        accessibilityLabel={card?.wallpaper ? 'Toggle full player card' : undefined}
        disabled={!card?.wallpaper}
        onPress={() => setExpanded((v) => !v)}
        style={
          image
            ? { width: '100%', aspectRatio: 3.25, backgroundColor: C.raised }
            : { height: 86, backgroundColor: C.raised }
        }
      >
        {image ? (
          <ArtworkImage
            candidates={candidates}
            label={card?.name ?? 'Equipped player card'}
            contentFit="cover"
            priority="high"
            style={{ width: '100%', aspectRatio: 3.25 }}
          />
        ) : (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 16 }}>
            <Text style={S.small}>Player card unavailable</Text>
          </View>
        )}
        <LinearGradient
          colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.85)']}
          style={{ position: 'absolute', left: 0, right: 0, top: '42%', bottom: 0 }}
        />
        {onEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change player card and title"
            onPress={onEdit}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 2,
              right: 2,
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <NavSurface
              pointerEvents="none"
              glassRadius={14}
              style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface }}
            >
              <Feather name="edit-2" size={13} color={C.ink} />
            </NavSurface>
          </Pressable>
        )}
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 10, gap: 1 }}>
          <Text
            style={[
              S.h2,
              {
                fontSize: 20,
                color: '#FFFFFF',
                textShadowColor: 'rgba(0,0,0,0.55)',
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 4,
              },
            ]}
            numberOfLines={1}
          >
            {name}
            {!player.hidden && !you && player.tag ? (
              <Text style={{ color: 'rgba(235,235,245,0.75)', fontSize: 15, fontWeight: '500' }}>
                {' '}
                #{player.tag}
              </Text>
            ) : null}
          </Text>
          {title && !title.name.startsWith('Unresolved') && (
            <Text style={[S.small, { color: 'rgba(235,235,245,0.75)', fontWeight: '600' }]} numberOfLines={1}>
              {title.name}
            </Text>
          )}
        </View>
      </Pressable>
      <View style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 7 }}>
        <View style={S.between}>
          <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
            {player.hideLevel
              ? 'Level hidden'
              : player.level != null
                ? `Level ${player.level}`
                : 'Level unavailable'}
          </Text>
          {xp !== undefined && (
            <Text style={[S.small, { fontVariant: ['tabular-nums'] }]}>
              {xp.toLocaleString()} / 5,000 XP
            </Text>
          )}
        </View>
        {xp !== undefined && <ProgressBar value={xp} max={5000} />}
        {note && <Text style={S.small}>{note}</Text>}
      </View>
      {expanded && card?.wallpaper && (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
          <ArtworkImage
            candidates={cardArtworkCandidates(card, 'large', catalog)}
            label="Full player card artwork"
            contentFit="contain"
            style={{ width: '100%', height: 340, borderRadius: 14 }}
          />
        </View>
      )}
    </View>
  );
}
