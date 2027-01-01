import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AppModel } from '../state/useApp';
import { safeError } from '../core/validation';
import { Button } from './components';
import { useTheme } from './theme';

export interface GroupChatRoomOption {
  id: string;
  label: string;
  room: string;
}

export function GroupChatCard({
  model,
  title,
  detail,
  rooms,
  names = {},
  connectError,
  testID,
}: {
  model: AppModel;
  title: string;
  detail?: string;
  rooms: GroupChatRoomOption[];
  names?: Record<string, string>;
  connectError?: string;
  testID: string;
}) {
  const { C, S } = useTheme();
  const [selectedId, setSelectedId] = useState(rooms[0]?.id),
    [body, setBody] = useState(''),
    [sending, setSending] = useState(false),
    [sendError, setSendError] = useState('');
  const selected = rooms.find((room) => room.id === selectedId) ?? rooms[0];
  useEffect(() => {
    if (!rooms.some((room) => room.id === selectedId)) setSelectedId(rooms[0]?.id);
  }, [rooms, selectedId]);
  const key = selected?.room.toLowerCase(),
    messages = useMemo(
      () => (key ? (model.chat.groupMessages?.[key] ?? []) : []),
      [key, model.chat.groupMessages],
    );
  if (!selected) return null;
  const visible = messages.slice(-8),
    connected = model.chat.status === 'ready',
    error =
      sendError || connectError || (model.chat.status === 'error' ? model.chat.error : undefined);
  const send = async () => {
    if (sending || !body.trim()) return;
    setSending(true);
    setSendError('');
    const draft = body;
    try {
      await model.sendGroupChat(selected.room, draft);
      setBody((value) => (value === draft ? '' : value));
    } catch (reason) {
      setSendError(safeError(reason).message);
    } finally {
      setSending(false);
    }
  };
  return (
    <View testID={testID} style={[S.card, { gap: 10 }]}>
      <View style={{ gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="message-circle" size={17} color={C.accent} />
          <Text style={[S.h3, { flex: 1 }]}>{title}</Text>
          <Text style={[S.small, { color: connected ? C.mint : C.gold, fontSize: 11 }]}>
            {connected ? 'Connected' : 'Connecting'}
          </Text>
        </View>
        <Text style={S.small}>
          {detail ?? 'Temporary Riot group chat. Messages are not saved to chat history.'}
        </Text>
      </View>
      {rooms.length > 1 ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {rooms.map((room) => {
            const active = room.id === selected.id;
            return (
              <Pressable
                key={room.id}
                testID={`${testID}-${room.id}`}
                accessibilityRole="button"
                accessibilityLabel={`Open ${room.label} chat`}
                accessibilityState={{ selected: active }}
                onPress={() => setSelectedId(room.id)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 999,
                  backgroundColor: active ? `${C.accent}24` : C.raised,
                  borderWidth: 0.5,
                  borderColor: active ? C.accent : C.border,
                }}
              >
                <Text
                  style={[S.small, { color: active ? C.accent : C.ink, fontWeight: '800' }]}
                >
                  {room.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <View style={{ gap: 7, minHeight: 44, justifyContent: 'center' }}>
        {visible.length ? (
          visible.map((message) => {
            const outgoing = message.direction === 'outgoing';
            return (
              <View
                key={`${message.direction}:${message.id}`}
                style={{
                  alignSelf: outgoing ? 'flex-end' : 'flex-start',
                  maxWidth: '92%',
                  borderRadius: 13,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  backgroundColor: outgoing ? `${C.accent}18` : C.raised,
                  borderWidth: 0.5,
                  borderColor: C.border,
                  gap: 2,
                }}
              >
                {!outgoing ? (
                  <Text style={[S.small, { color: C.accent, fontSize: 10, fontWeight: '800' }]}>
                    {names[message.sender] ?? 'Player'}
                  </Text>
                ) : null}
                <Text selectable style={[S.body, { color: C.ink, fontSize: 13 }]}>
                  {message.body}
                </Text>
                <Text style={[S.small, { fontSize: 9, alignSelf: 'flex-end' }]}>
                  {new Date(message.at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {outgoing
                    ? ` · ${message.state === 'sent' ? '✓' : message.state === 'failed' ? 'Failed' : 'Sending'}`
                    : ''}
                </Text>
              </View>
            );
          })
        ) : (
          <Text style={[S.small, { textAlign: 'center', paddingVertical: 8 }]}>
            No group messages yet.
          </Text>
        )}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[S.small, { color: C.gold }]}>
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TextInput
          testID={`${testID}-input`}
          value={body}
          onChangeText={setBody}
          maxLength={1000}
          accessibilityLabel={`${selected.label} message text`}
          placeholder={`Message ${selected.label.toLowerCase()}…`}
          placeholderTextColor={C.subtle}
          returnKeyType="send"
          onSubmitEditing={() => void send()}
          style={[S.input, { flex: 1, minHeight: 44, paddingVertical: 10 }]}
        />
        <Button
          title={sending ? '…' : 'Send'}
          label={`Send ${selected.label} message`}
          icon="send"
          disabled={sending || !body.trim() || !connected}
          onPress={() => void send()}
        />
      </View>
    </View>
  );
}
