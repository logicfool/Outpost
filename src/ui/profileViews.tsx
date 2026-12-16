import { cardArtworkCandidates } from '../core/playerCardArt';
import { ArtworkImage } from './ArtworkImage';
import { PlayerAvatar } from './PlayerAvatar';
import React, { useState } from 'react';
import { playerLabel } from '../core/playerNames';
import { hydrateItem } from '../core/catalog';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Catalog } from '../core/types';
import type { PlayerRef } from '../core/playerTypes';
import { ProgressBar } from './components';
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
  return (
    <View
      style={{
        width: '100%',
        backgroundColor: C.surface,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: C.border,
        overflow: 'hidden',
      }}
    >
      <View
        style={
          image
            ? { width: '100%', aspectRatio: 3.1, backgroundColor: C.raised }
            : { height: 56, backgroundColor: C.raised }
        }
      >
        {image ? (
          <ArtworkImage
            candidates={candidates}
            label={card?.name ?? 'Equipped player card'}
            contentFit="cover"
            priority="high"
            style={{ width: '100%', aspectRatio: 3.1 }}
          />
        ) : (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 16 }}>
            <Text style={S.small}>Player card unavailable</Text>
          </View>
        )}
        {onEdit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change player card and title"
            onPress={onEdit}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 10,
              right: 10,
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: `${C.surface}EE`,
              borderWidth: 1,
              borderColor: C.border,
              opacity: pressed ? 0.78 : 1,
            })}
          >
            <Feather name="edit-2" size={17} color={C.ink} />
          </Pressable>
        )}
      </View>
      <View style={{ padding: 16, gap: 10 }}>
        <View style={S.row}>
          {!image && <PlayerAvatar card={card} catalog={catalog} size={40} />}
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text style={S.h2} numberOfLines={2}>
              {ownId ? playerLabel(player, ownId) : player.hidden ? 'Hidden player' : player.name}
              {!player.hidden && !you && player.tag ? (
                <Text style={{ color: C.muted, fontSize: 16, fontWeight: '500' }}>
                  {' '}
                  #{player.tag}
                </Text>
              ) : null}
            </Text>
            {title && !title.name.startsWith('Unresolved') && (
              <Text style={[S.small, { color: C.gold, fontWeight: '600' }]}>{title.name}</Text>
            )}
          </View>
        </View>
        <View style={[S.between, { flexWrap: 'wrap', gap: 6 }]}>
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
        {card?.wallpaper && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle full player card"
            onPress={() => setExpanded((v) => !v)}
            hitSlop={8}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 44,
              paddingTop: 6,
              borderTopWidth: 1,
              borderTopColor: C.border,
              opacity: pressed ? 0.72 : 1,
            })}
          >
            <Text style={[S.small, { color: C.muted, fontWeight: '600' }]}>
              {expanded ? 'Hide full artwork' : 'View full artwork'}
            </Text>
            <Feather
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={C.subtle}
            />
          </Pressable>
        )}
        {expanded && card?.wallpaper && (
          <ArtworkImage
            candidates={cardArtworkCandidates(card, 'large', catalog)}
            label="Full player card artwork"
            contentFit="contain"
            style={{ width: '100%', height: 340, borderRadius: 12 }}
          />
        )}
      </View>
    </View>
  );
}
