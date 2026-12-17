import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Image } from './CachedImage';
import { ProgressBar } from './components';
import { Bone, SkeletonGroup } from './Skeleton';
import { useTheme } from './theme';

export type RankColumnData = {
  label: string;
  name: string;
  image?: string;
  detail?: string;
  progress?: { value: number; max?: number };
  loading?: boolean;
  testID?: string;
  fallbackIcon?: React.ComponentProps<typeof Feather>['name'];
};

export function RankComparisonColumns({
  left,
  right,
  iconSize = 58,
}: {
  left: RankColumnData;
  right: RankColumnData;
  iconSize?: number;
}) {
  const { C, S } = useTheme();
  const renderColumn = (col: RankColumnData) => (
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
      <Text
        style={[S.small, { fontSize: 11, letterSpacing: 0.4, textAlign: 'center' }]}
        numberOfLines={1}
      >
        {col.label}
      </Text>
      {col.image ? (
        <Image
          source={{ uri: col.image }}
          contentFit="contain"
          style={{ width: iconSize, height: iconSize }}
        />
      ) : col.loading ? (
        <SkeletonGroup label="Loading player rank">
          <Bone width={iconSize} height={iconSize} radius={iconSize / 3} />
        </SkeletonGroup>
      ) : (
        <View
          style={{
            width: iconSize,
            height: iconSize,
            borderRadius: iconSize / 2,
            backgroundColor: C.raised,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Feather
            name={col.fallbackIcon ?? 'award'}
            size={Math.round(iconSize * 0.46)}
            color={C.subtle}
          />
        </View>
      )}
      <Text
        testID={col.testID}
        style={[S.h3, { textAlign: 'center', fontVariant: ['tabular-nums'] }]}
        numberOfLines={1}
      >
        {col.name}
      </Text>
      {col.detail ? (
        <Text
          style={[S.small, { textAlign: 'center', fontVariant: ['tabular-nums'] }]}
          numberOfLines={1}
        >
          {col.detail}
        </Text>
      ) : null}
      {col.progress ? (
        <View style={{ alignSelf: 'stretch', marginTop: 2 }}>
          <ProgressBar value={col.progress.value} max={col.progress.max ?? 100} />
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {renderColumn(left)}
      <View
        style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.border, marginVertical: 4 }}
      />
      {renderColumn(right)}
    </View>
  );
}

export function RankComparisonCard({
  title,
  actionLabel,
  onPress,
  accessibilityLabel,
  left,
  right,
  note,
  footer,
  footerAction,
  iconSize,
}: {
  title?: string;
  actionLabel?: string;
  onPress?(): void;
  accessibilityLabel?: string;
  left: RankColumnData;
  right: RankColumnData;
  note?: string;
  footer?: React.ReactNode;
  footerAction?: {
    label: string;
    accessibilityLabel?: string;
    disabled?: boolean;
    onPress(): void;
  };
  iconSize?: number;
}) {
  const { C, S } = useTheme();
  const body = (
    <>
      {title ? (
        <View style={S.between}>
          <Text style={S.h3}>{title}</Text>
          {onPress ? (
            <View style={[S.row, { gap: 4 }]}>
              {actionLabel ? <Text style={S.small}>{actionLabel}</Text> : null}
              <Feather name="chevron-right" size={16} color={C.subtle} />
            </View>
          ) : null}
        </View>
      ) : null}
      {note ? <Text style={S.small}>{note}</Text> : null}
      <RankComparisonColumns left={left} right={right} iconSize={iconSize} />
      {footer}
      {footerAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={footerAction.accessibilityLabel ?? footerAction.label}
          disabled={footerAction.disabled}
          onPress={footerAction.onPress}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 44,
            borderTopWidth: 1,
            borderTopColor: C.border,
            paddingTop: 10,
            opacity: footerAction.disabled ? 0.5 : pressed ? 0.72 : 1,
          })}
        >
          <Text
            style={[
              S.small,
              { fontWeight: '600', color: footerAction.disabled ? C.subtle : C.ink },
            ]}
          >
            {footerAction.label}
          </Text>
          <Feather name="chevron-right" size={16} color={C.subtle} />
        </Pressable>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title ?? 'Open career summary'}
        onPress={onPress}
        style={({ pressed }) => [S.card, { opacity: pressed ? 0.85 : 1 }]}
      >
        {body}
      </Pressable>
    );
  }
  return <View style={S.card}>{body}</View>;
}
