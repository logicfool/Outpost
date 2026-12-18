import React, { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Feather } from '@expo/vector-icons';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { NavSurface, useNavGlass } from './NavSurface';
import { useTheme } from './theme';

const ScrollHeaderContext = createContext<ReturnType<typeof Animated.event> | undefined>(undefined);
export const TabSwitcherContext = createContext<ReactNode>(null);
type ToolbarAction = {
  icon: React.ComponentProps<typeof Feather>['name'];
  label: string;
  testID?: string;
  onPress(): void;
};
const ToolbarContext = createContext<{ action?: ToolbarAction; compact: boolean; show: boolean }>({
  compact: false,
  show: false,
});

function TabToolbar({ action }: { action?: ToolbarAction }) {
  const switcher = useContext(TabSwitcherContext);
  const { C } = useTheme();
  if (!switcher && !action) return null;
  return (
    <View style={styles.tabActions} pointerEvents="box-none">
      <NavSurface
        pointerEvents="none"
        glassRadius={18}
        style={[styles.capsule, { backgroundColor: C.surface }]}
        glassStyle={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
      />
      {switcher}
      {action && (
        <Pressable
          testID={action.testID}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [toolbarButton, pressed && { opacity: 0.65 }]}
        >
          <Feather name={action.icon} size={19} color={C.ink} />
        </Pressable>
      )}
    </View>
  );
}

export function TabHeader({ title, leading }: { title: string; leading?: ReactNode }) {
  const { S } = useTheme();
  const { action, compact, show } = useContext(ToolbarContext);
  return (
    <View style={styles.tabHeader} testID="tab-header">
      {leading}
      <Text accessibilityRole="header" style={[S.title, styles.tabTitle]} numberOfLines={1}>
        {title}
      </Text>
      {show && !compact && <TabToolbar action={action} />}
    </View>
  );
}

export function ScrollHeader({ title, action, children }: {
  title: string;
  action?: ToolbarAction;
  children: ReactNode;
}) {
  const { C } = useTheme();
  const glass = useNavGlass();
  const offset = useRef(new Animated.Value(0)).current;
  const [compact, setCompact] = useState(false);
  const isCompact = useRef(false);
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: offset } } }], {
        useNativeDriver: true,
        listener: (event: { nativeEvent: { contentOffset: { y: number } } }) => {
          const next = event.nativeEvent.contentOffset.y >= 48;
          if (isCompact.current !== next) {
            isCompact.current = next;
            setCompact(next);
          }
        },
      }),
    [offset],
  );
  const opacity = offset.interpolate({
    inputRange: [24, 56],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const translateY = offset.interpolate({
    inputRange: [24, 56],
    outputRange: [-8, 0],
    extrapolate: 'clamp',
  });

  return (
    <ScrollHeaderContext.Provider value={onScroll}>
      <ToolbarContext.Provider value={{ action, compact, show: true }}>
        {children}
      </ToolbarContext.Provider>
      <Animated.View
        testID={`compact-scroll-header-${title.toLowerCase().replaceAll(' ', '-')}`}
        pointerEvents={compact ? 'box-none' : 'none'}
        accessibilityElementsHidden={!compact}
        importantForAccessibility={compact ? 'auto' : 'no-hide-descendants'}
        aria-hidden={!compact}
        style={[styles.header, { opacity, transform: [{ translateY }] }]}
      >
        <NavSurface
          pointerEvents="box-none"
          glassRadius={0}
          style={[
            styles.surface,
            {
              backgroundColor: glass ? `${C.surface}F2` : C.surface,
              borderBottomColor: C.border,
            },
          ]}
        >
          <Text numberOfLines={1} style={[styles.title, { color: C.ink }]} aria-hidden>
            {title}
          </Text>
          {compact && <TabToolbar action={action} />}
        </NavSurface>
      </Animated.View>
    </ScrollHeaderContext.Provider>
  );
}

export function useScrollHeader() {
  const onScroll = useContext(ScrollHeaderContext);
  return onScroll ? { onScroll, scrollEventThrottle: 16 as const } : {};
}

const styles = StyleSheet.create({
  tabHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  tabTitle: { flex: 1, minWidth: 0 },
  tabActions: { flexDirection: 'row', alignItems: 'center' },
  capsule: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    right: 0,
    borderRadius: 18,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
  },
  surface: {
    height: 44,
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
});

export const toolbarButton = {
  width: 44,
  height: 44,
  alignItems: 'center',
  justifyContent: 'center',
} as const;
