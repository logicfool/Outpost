import React, { useEffect, useState } from 'react';
import { Image, Platform, Pressable, Text, View } from 'react-native';
import { safeError } from '../core/validation';
import { useTheme } from './theme';

type IconModule = {
  isSupported?: boolean;
  getIcon?: () => Promise<string | null>;
  setIcon?: (name: string | null) => Promise<string | null> | string | null | false;
};

function iconModule(): IconModule | undefined {
  if (!['ios', 'android'].includes(Platform.OS)) return;
  try {
    return require('expo-quick-actions/icon') as IconModule;
  } catch {
    return;
  }
}

const ICONS = [
  { id: null as string | null, label: 'Default', source: require('../../assets/icon.png') },
  { id: 'crimson', label: 'Crimson', source: require('../../assets/icon-crimson.png') },
  { id: 'emerald', label: 'Emerald', source: require('../../assets/icon-emerald.png') },
  { id: 'violet', label: 'Violet', source: require('../../assets/icon-violet.png') },
];

export function AppIconPicker() {
  const { C, S } = useTheme();
  const [current, setCurrent] = useState<string | null>(null),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const native = iconModule();
  useEffect(() => {
    if (!native?.isSupported || !native.getIcon) return;
    void native
      .getIcon()
      .then((value) => setCurrent(value === 'Default' ? null : value))
      .catch(() => {});
  }, [native]);
  if (!native?.isSupported || !native.setIcon) return null;
  const choose = async (id: string | null) => {
    if (busy || id === current) return;
    setBusy(true);
    setMessage('');
    try {
      const changed = await native.setIcon!(id);
      if (changed === false) throw new Error('Android could not switch the launcher icon.');
      const confirmed = native.getIcon ? await native.getIcon() : id;
      setCurrent(confirmed === 'Default' ? null : confirmed ?? id);
      if (Platform.OS === 'android') setMessage('Android may restart Outpost to apply the launcher icon.');
    } catch (error) {
      setMessage(safeError(error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <Text style={S.h3}>App icon</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {ICONS.map((icon) => {
          const selected = icon.id === current || (!icon.id && !current);
          return (
            <Pressable
              key={icon.id ?? 'default'}
              accessibilityRole="button"
              accessibilityLabel={`Use ${icon.label} app icon`}
              disabled={busy}
              onPress={() => void choose(icon.id)}
              style={({ pressed }) => ({
                width: 66,
                alignItems: 'center',
                gap: 5,
                opacity: busy ? 0.55 : pressed ? 0.75 : 1,
              })}
            >
              <Image
                source={icon.source}
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 13,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? C.accent : C.border,
                }}
              />
              <Text style={[S.small, { fontSize: 11, color: selected ? C.ink : C.subtle }]}>{icon.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {message ? <Text style={S.small}>{message}</Text> : null}
    </View>
  );
}
