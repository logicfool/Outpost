import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { liveNotifyView } from '../core/liveNotify';
import type { MatchProgress } from '../core/matchTypes';
import type { LiveGame } from '../core/types';

const CHANNEL = 'live-match';
const NOTIFICATION_ID = 'outpost-live-match';

type LiveActivityModule = typeof import('expo-live-activity');
const liveActivity = (): LiveActivityModule | undefined => {
  if (Platform.OS !== 'ios') return;
  try {
    return require('expo-live-activity');
  } catch {
    return undefined;
  }
};

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Live match',
    importance: Notifications.AndroidImportance.HIGH,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
    vibrationPattern: [0],
    enableVibrate: false,
    sound: '',
  });
}

async function ensurePermission() {
  const { enableNotifications } = require('../platform/notifications');
  await enableNotifications();
  return (await Notifications.getPermissionsAsync()).granted;
}

async function postAndroid(title: string, body?: string): Promise<boolean> {
  await ensureChannel();
  if (!(await ensurePermission())) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: NOTIFICATION_ID,
    content: {
      title,
      body,
      sticky: true,
      autoDismiss: false,
      categoryIdentifier: 'live-match',
      data: { liveMatch: true },
    },
    trigger: { channelId: CHANNEL },
  });
  return true;
}

async function clearAndroid() {
  await Notifications.dismissNotificationAsync(NOTIFICATION_ID).catch(() => {});
}

/**
 * Mirrors the in-progress match score onto the platform live surface: the iOS
 * Dynamic Island / lock-screen Live Activity and an ongoing Android
 * notification (presented as a live-update pill on Android 16+).
 */
export function useLiveNotifier(
  game: LiveGame | undefined,
  mapName?: string,
  enabled = true,
  liveProgress?: MatchProgress,
) {
  const activity = useRef<string | undefined>(undefined),
    lastKey = useRef<string | undefined>(undefined),
    pendingAndroidKey = useRef<string | undefined>(undefined);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!enabled || !game?.matchId || (game.state !== 'in_game' && game.state !== 'agent_select'))
      return;
    const timer = setInterval(() => setRetryTick((value) => value + 1), 5000);
    return () => clearInterval(timer);
  }, [enabled, game?.matchId, game?.state]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const module = liveActivity(),
      subscription = module?.addActivityUpdatesListener?.((event) => {
        if (
          event.activityID === activity.current &&
          (event.activityState === 'dismissed' ||
            event.activityState === 'stale' ||
            event.activityState === 'ended')
        ) {
          activity.current = undefined;
          lastKey.current = undefined;
        }
      });
    if (!subscription) return;
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
    const view = enabled ? liveNotifyView(game, mapName, liveProgress) : undefined;
    if (!view) {
      pendingAndroidKey.current = undefined;
      lastKey.current = undefined;
      const module = liveActivity();
      if (activity.current && module)
        try {
          module.stopActivity(activity.current, {
            title: 'Match ended',
            imageName: 'outpost_live',
            dynamicIslandImageName: 'outpost_live',
          });
        } catch {}
      activity.current = undefined;
      if (Platform.OS === 'android') void clearAndroid();
      return;
    }
    if (view.key === lastKey.current || view.key === pendingAndroidKey.current) return;
    if (Platform.OS === 'ios') {
      const module = liveActivity();
      if (!module) return;
      const state = {
        title: view.title,
        ...(view.subtitle ? { subtitle: view.subtitle } : {}),
        imageName: view.agentImage ?? 'outpost_live',
        dynamicIslandImageName: view.agentImage ?? 'outpost_live',
        ...(view.timerEndAt ? { progressBar: { date: view.timerEndAt } } : {}),
        ...(view.timerStartAt ? { timerStartDate: view.timerStartAt } : {}),
      };
      let delivered = false;
      if (activity.current)
        try {
          module.updateActivity(activity.current, state);
          delivered = true;
        } catch {
          activity.current = undefined;
        }
      if (!activity.current)
        try {
          activity.current =
            module.startActivity(state, {
              backgroundColor: '101014',
              titleColor: 'FFFFFF',
              subtitleColor: 'EBEBF5',
              progressViewTint: 'FF4655',
              imageSize: { width: 44, height: 44 },
              contentFit: 'contain',
              deepLinkUrl: 'outpost://live',
            }) ?? undefined;
          delivered = !!activity.current;
        } catch {}
      if (delivered) lastKey.current = view.key;
      return;
    }
    pendingAndroidKey.current = view.key;
    void postAndroid(view.title, view.subtitle)
      .then((posted) => {
        if (pendingAndroidKey.current !== view.key) return;
        pendingAndroidKey.current = undefined;
        if (posted) lastKey.current = view.key;
      })
      .catch(() => {
        if (pendingAndroidKey.current === view.key) pendingAndroidKey.current = undefined;
      });
  }, [game, mapName, enabled, liveProgress, retryTick]);
}
