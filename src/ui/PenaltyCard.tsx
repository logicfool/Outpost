import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import { penaltyActive, type PenaltyReport } from '../core/penalties';
import { useTheme } from './theme';

function remaining(expiresAt?: number, games?: number) {
  const parts: string[] = [];
  if (expiresAt && expiresAt > Date.now()) {
    const minutes = Math.max(1, Math.ceil((expiresAt - Date.now()) / 60000));
    parts.push(minutes >= 90 ? `${Math.ceil(minutes / 60)}h left` : `${minutes}m left`);
  }
  if (games) parts.push(`${games} ${games === 1 ? 'game' : 'games'} remaining`);
  return parts.join(' · ');
}

export function PenaltyCard({ model }: { model: AppModel }) {
  const { C, S } = useTheme();
  const [report, setReport] = useState<PenaltyReport | undefined>();
  useEffect(() => {
    let alive = true;
    setReport(undefined);
    if (model.active?.demo || typeof model.penalties !== 'function') return;
    model
      .penalties()
      .then((data) => {
        if (alive) setReport(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [model.active?.puuid, model.active?.demo, model.penalties]);
  const active = (report?.penalties ?? []).filter((penalty) => penaltyActive(penalty));
  if (!active.length) return null;
  return (
    <View testID="penalty-card" style={[S.card, { gap: 9, borderColor: `${C.gold}88`, borderWidth: 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
        <Feather name="alert-triangle" size={18} color={C.gold} />
        <View style={{ flex: 1 }}>
          <Text style={S.h3}>Riot penalty active</Text>
          <Text style={S.small}>Queue or match restrictions may apply to this account.</Text>
        </View>
      </View>
      {active.slice(0, 3).map((penalty) => (
        <View key={penalty.id} style={{ borderTopWidth: 1, borderTopColor: C.border, paddingTop: 8, gap: 3 }}>
          <Text style={[S.body, { color: C.ink }]}>
            {penalty.effects[0] ?? penalty.warning ?? 'Account restriction'}
          </Text>
          {penalty.effects.slice(1).map((effect) => (
            <Text key={effect} style={S.small}>{effect}</Text>
          ))}
          {remaining(penalty.expiresAt, penalty.gamesRemaining) ? (
            <Text style={[S.small, { color: C.gold }]}>{remaining(penalty.expiresAt, penalty.gamesRemaining)}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
