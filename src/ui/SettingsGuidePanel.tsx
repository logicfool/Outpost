import React, { useState } from 'react';
import { Linking, Modal, ScrollView, Text, View } from 'react-native';
import { Button, ModalHeader, ModalPage } from './components';
import { useTheme } from './theme';

const SECTIONS: [string, string][] = [
  [
    'Safe Mode and game actions',
    'Safe Mode is the default protection for anything that can change your Riot account: locking an agent, entering queue, or leaving a match. Turn it off only when you want one-tap game actions. Destructive or penalty-bearing actions still ask for confirmation.',
  ],
  [
    'Live detection',
    'Auto-detect polls Riot while Outpost is open so party and match state appear without repeated manual refreshes. Auto-open moves you to Game Details once, when a new agent select or match begins; it does not keep pulling you back after you leave that screen.',
  ],
  [
    'Platform selection',
    'PC, PlayStation and Xbox change which queues and match history Outpost treats as primary. Console queues share Riot’s console pool, so PlayStation and Xbox use the same underlying queue data while preserving your chosen presentation.',
  ],
  [
    'Notifications and background refresh',
    'Store, wishlist, chat and Riot mail checks are scheduled conservatively and deduplicated. Background refresh depends on the phone operating system and can be delayed or suspended by battery policy. Message previews control whether lock-screen notifications include names and text.',
  ],
  [
    'Backups and storage',
    'Account backups are local files you control; they do not include Riot tokens, cookies, chats or pending purchases. Storage breakdown separates compact match indexes from large full reports and lets you delete reports or observed shop history without removing accounts or presets.',
  ],
  [
    'Privacy',
    'Riot sign-in tokens stay in secure device storage. Chats are encrypted locally. Share cards are rendered on the device and are uploaded only if you choose a destination in the system share sheet.',
  ],
];

export function SettingsGuidePanel() {
  const { C, S } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button title="How settings work" secondary icon="help-circle" onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setOpen(false)}>
        <ModalPage>
          <ModalHeader title="How settings work" closeLabel="Close settings guide" onClose={() => setOpen(false)} />
          <ScrollView contentContainerStyle={S.content}>
            {SECTIONS.map(([title, body]) => (
              <View key={title} style={S.card}>
                <Text style={S.h3}>{title}</Text>
                <Text style={S.body}>{body}</Text>
              </View>
            ))}
            <View style={S.card}>
              <Text style={S.h3}>Need help or found a bug?</Text>
              <Text style={S.body}>
                Include what you expected, what happened, your phone/platform, and whether the account
                was in game. Do not attach Riot cookies, tokens or passwords. Diagnostics are redacted
                before export.
              </Text>
              <Button
                title="Send feedback"
                icon="message-circle"
                onPress={() => void Linking.openURL('https://github.com/logicfool/Outpost/issues/new').catch(() => {})}
              />
            </View>
            <Text style={[S.small, { color: C.subtle }]}>
              Outpost is unofficial and is not endorsed by Riot Games.
            </Text>
          </ScrollView>
        </ModalPage>
      </Modal>
    </>
  );
}
