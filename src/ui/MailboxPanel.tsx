import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import type { RiotMail } from '../core/mailbox';
import { mailSummary, mailTitle, unreadMailCount } from '../core/mailbox';
import { APP_ANNOUNCEMENTS } from '../core/announcements';
import { safeError } from '../core/validation';
import { Badge, Button, Empty, ModalHeader, ModalPage } from './components';
import { Skeleton } from './Skeleton';
import { useNavInset } from './NavInsets';
import { useTheme } from './theme';

const dateLabel = (at: number) =>
  `${new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
function stateColor(mail: RiotMail, C: ReturnType<typeof useTheme>['C']) {
  if (mail.state === 'NEW') return C.accent;
  if (mail.state === 'ACKNOWLEDGED') return C.mint;
  return C.subtle;
}
function MailRow({
  mail,
  open,
  onPress,
}: {
  mail: RiotMail;
  open: boolean;
  onPress(): void;
}) {
  const { C, S } = useTheme();
  const hidden = new Set(['product', 'category', 'offenderRiotId', 'recipientType']),
    extra = Object.entries(mail.fields).filter(([key, value]) => !hidden.has(key) && value);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${open ? 'Close' : 'Open'} mail: ${mailTitle(mail)}`}
      onPress={onPress}
      style={[S.card, { gap: 8, paddingVertical: 13 }]}
    >
      <View style={S.row}>
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: mail.state === 'NEW' ? `${C.accent}18` : C.raised,
          }}
        >
          <Feather
            name={mail.tags.includes('ga-reporter-feedback-notification') ? 'flag' : 'mail'}
            size={17}
            color={stateColor(mail, C)}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text style={S.h3} numberOfLines={1}>
            {mailTitle(mail)}
          </Text>
          <Text style={S.small} numberOfLines={open ? undefined : 2}>
            {mailSummary(mail)}
          </Text>
          <Text style={[S.small, { fontSize: 11 }]}>{dateLabel(mail.createdAt)}</Text>
        </View>
        {mail.state === 'NEW' ? <Badge text="NEW" color={C.accent} /> : null}
        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={17} color={C.subtle} />
      </View>
      {open ? (
        <View
          style={{
            borderTopWidth: 0.5,
            borderTopColor: C.border,
            paddingTop: 9,
            gap: 7,
          }}
        >
          <Text style={S.small}>Type · {mail.type.replaceAll('_', ' ')}</Text>
          {mail.category ? <Text style={S.small}>Category · {mail.category.replaceAll('_', ' ')}</Text> : null}
          {mail.offenderRiotId ? <Text style={S.small}>Reported player · {mail.offenderRiotId}</Text> : null}
          {extra.map(([key, value]) => (
            <Text key={key} style={S.small}>
              {key.replaceAll('_', ' ')} · {value}
            </Text>
          ))}
          {mail.tags.length ? <Text style={S.small}>Tags · {mail.tags.join(', ')}</Text> : null}
          <Text style={[S.small, { color: C.subtle }]}>
            Riot does not expose an acknowledgment action to Outpost; required acknowledgments still happen in VALORANT.
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
export function MailboxPanel({ model, onBack }: { model: AppModel; onBack(): void }) {
  const { C, S } = useTheme(),
    bottom = useNavInset(),
    [state, setState] = useState<
      | { status: 'loading' }
      | { status: 'ready'; mails: RiotMail[]; fetchedAt: number }
      | { status: 'error'; message: string }
    >({ status: 'loading' }),
    [refreshing, setRefreshing] = useState(false),
    [openId, setOpenId] = useState<string>();
  const load = useCallback(
    async (fresh = false) => {
      if (fresh) setRefreshing(true);
      else setState({ status: 'loading' });
      try {
        const mails = await model.mailbox(fresh);
        setState({ status: 'ready', mails, fetchedAt: Date.now() });
      } catch (reason) {
        setState({ status: 'error', message: safeError(reason).message });
      } finally {
        setRefreshing(false);
      }
    },
    [model.mailbox],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const mails = state.status === 'ready' ? state.mails : [],
    unread = unreadMailCount(mails);
  return (
    <ModalPage>
      <ModalHeader title="Mail & News" closeLabel="Back from mail and news" onClose={onBack} />
      <ScrollView
        testID="mailbox-screen"
        contentContainerStyle={[S.content, { paddingBottom: bottom + 24 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={C.accent}
          />
        }
      >
        {state.status === 'loading' ? (
          <Skeleton kind="row" count={4} label="Loading Riot mail" />
        ) : state.status === 'error' ? (
          <View style={{ gap: 12 }}>
            <Empty title="Riot mail unavailable" detail={state.message} icon="mail" />
            <Button title="Try again" onPress={() => void load(true)} />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <View style={[S.card, S.row]} testID="mailbox-summary">
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={S.h2}>In-game mailbox</Text>
                <Text style={S.small}>
                  {unread ? `${unread} unread` : 'No unread mail'} · report feedback and Riot account notices
                </Text>
              </View>
              {unread ? <Badge text={String(unread)} color={C.accent} /> : null}
            </View>
            {mails.length ? (
              mails.map((mail) => (
                <MailRow
                  key={mail.id}
                  mail={mail}
                  open={openId === mail.id}
                  onPress={() => {
                    const opening = openId !== mail.id;
                    setOpenId(opening ? mail.id : undefined);
                    if (opening && mail.state === 'NEW') {
                      setState((current) =>
                        current.status === 'ready'
                          ? {
                              ...current,
                              mails: current.mails.map((entry) =>
                                entry.id === mail.id ? { ...entry, state: 'READ' } : entry,
                              ),
                            }
                          : current,
                      );
                      void model.markMailSeen(mail.id).catch(() => {});
                    }
                  }}
                />
              ))
            ) : (
              <Empty
                title="Mailbox empty"
                detail="Riot report feedback and account notices will appear here."
                icon="inbox"
              />
            )}
            <View style={{ gap: 10 }} testID="news-announcements">
              <Text style={S.h2}>News & announcements</Text>
              {APP_ANNOUNCEMENTS.map((item) => (
                <View key={item.id} style={[S.card, { gap: 5 }]}>
                  <View style={S.row}>
                    <Text style={[S.h3, { flex: 1 }]}>{item.title}</Text>
                    <Text style={S.small}>
                      {new Date(item.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                    </Text>
                  </View>
                  <Text style={S.small}>{item.body}</Text>
                </View>
              ))}
              <Text style={S.small}>
                Optional announcement notifications can be enabled in Settings › Notifications.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </ModalPage>
  );
}
