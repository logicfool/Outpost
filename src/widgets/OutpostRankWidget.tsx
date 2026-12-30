import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  aspectRatio,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  resizable,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

type RankWidgetAccount = {
  slot: string;
  accountName: string;
  rankName: string;
  rr?: number;
  record?: string;
  rankImage?: string;
};

type RankWidgetProps = {
  updatedAt: number;
  activeSlot: string;
  accounts: RankWidgetAccount[];
};

type RankWidgetConfiguration = {
  account: string;
};

const OutpostRankWidget = (
  props: RankWidgetProps,
  environment: WidgetEnvironment<RankWidgetConfiguration>,
) => {
  'widget';
  const selected = environment.configuration?.account || props.activeSlot || 'active';
  const account =
    (selected === 'active'
      ? props.accounts.find((entry) => entry.slot === props.activeSlot)
      : props.accounts.find((entry) => entry.slot === selected)) ?? props.accounts[0];
  const compact = environment.widgetFamily === 'systemSmall';
  const lockscreen = environment.widgetFamily?.startsWith('accessory') === true;

  if (!account) {
    return (
      <VStack
        alignment="center"
        spacing={6}
        modifiers={[
          containerBackground('#101014', 'widget'),
          padding({ all: 14 }),
          frame({ maxWidth: 1000, maxHeight: 1000 }),
          widgetURL('outpost://ranked'),
        ]}>
        <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), foregroundStyle('#FFFFFF')]}>
          Outpost
        </Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#9AA0AA'), lineLimit(2)]}>
          Sign in to track your rank
        </Text>
      </VStack>
    );
  }

  if (lockscreen) {
    return (
      <VStack
        alignment="center"
        spacing={2}
        modifiers={[padding({ all: 4 }), frame({ maxWidth: 1000, maxHeight: 1000 }), widgetURL('outpost://ranked')]}>
        {account.rankImage ? (
          <Image
            uiImage={account.rankImage}
            modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ maxWidth: 32, maxHeight: 32 })]}
          />
        ) : null}
        <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle('#FFFFFF'), lineLimit(1)]}>
          {typeof account.rr === 'number' ? `${account.rr} RR` : account.rankName}
        </Text>
      </VStack>
    );
  }

  return (
    <HStack
      alignment="center"
      spacing={compact ? 9 : 12}
      modifiers={[
        containerBackground('#101014', 'widget'),
        padding({ all: compact ? 11 : 14 }),
        frame({ maxWidth: 1000, maxHeight: 1000 }),
        widgetURL('outpost://ranked'),
      ]}>
      {account.rankImage ? (
        <Image
          uiImage={account.rankImage}
          modifiers={[
            resizable(),
            aspectRatio({ contentMode: 'fit' }),
            frame({ width: compact ? 48 : 58, height: compact ? 48 : 58 }),
          ]}
        />
      ) : null}
      <VStack alignment="leading" spacing={3} modifiers={[frame({ maxWidth: 1000, alignment: 'leading' })]}>
        <Text modifiers={[font({ size: 9, weight: 'bold' }), foregroundStyle('#FF4655'), lineLimit(1)]}>
          {account.accountName}
        </Text>
        <Text modifiers={[font({ size: compact ? 17 : 20, weight: 'bold', design: 'rounded' }), foregroundStyle('#FFFFFF'), lineLimit(1)]}>
          {account.rankName}
        </Text>
        <Text modifiers={[font({ size: compact ? 11 : 12, weight: 'semibold' }), foregroundStyle('#AEB4BF'), lineLimit(1)]}>
          {typeof account.rr === 'number' ? `${account.rr} RR` : 'RR hidden'}
          {account.record ? ` · ${account.record}` : ''}
        </Text>
      </VStack>
      <Spacer minLength={0} />
    </HStack>
  );
};

export default createWidget<RankWidgetProps, RankWidgetConfiguration>(
  'OutpostRankWidget',
  OutpostRankWidget,
);
