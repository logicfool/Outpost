import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from './theme';
import { REFRESH_TIMER_SEGMENTS, refreshCycle } from '../core/refreshTimer';

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/** Compact ten-step circular countdown used for the synchronized live/party refresh lanes. */
export function RefreshTimer({
  intervalMs,
  dueAt,
  since,
  active = true,
  busy = false,
  onRefresh,
  accessibilityLabel,
  testID,
}: {
  intervalMs: number;
  dueAt?: number;
  since?: number;
  active?: boolean;
  busy?: boolean;
  onRefresh(): void;
  accessibilityLabel: string;
  testID?: string;
}) {
  const { C, S } = useTheme();
  const now = useNow(active);
  const cycle = refreshCycle(active ? now : 0, intervalMs, active ? dueAt : undefined, active ? since : undefined);
  const size = 36,
    radius = 13.5;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${accessibilityLabel}, ${cycle.remainingSeconds} seconds remaining`}
      onPress={onRefresh}
      disabled={busy}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed || busy ? 0.65 : 1,
      })}
    >
      <View style={{ width: size, height: size }}>
        {Array.from({ length: REFRESH_TIMER_SEGMENTS }, (_, index) => {
          const degrees = index * 36 - 90,
            radians = (degrees * Math.PI) / 180,
            filled = active && index < cycle.activeSegments;
          return (
            <View
              key={index}
              style={{
                position: 'absolute',
                width: 4,
                height: 8,
                borderRadius: 2,
                backgroundColor: filled ? C.accent : C.border,
                left: size / 2 + Math.cos(radians) * radius - 2,
                top: size / 2 + Math.sin(radians) * radius - 4,
                transform: [{ rotate: `${degrees + 90}deg` }],
              }}
            />
          );
        })}
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={[S.small, digits, { color: active ? C.ink : C.subtle, fontSize: 10, fontWeight: '800' }]}>
            {active ? cycle.remainingSeconds : '↻'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const digits = { fontVariant: ['tabular-nums'] as 'tabular-nums'[] };
