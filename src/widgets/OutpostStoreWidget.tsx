import { HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  aspectRatio,
  bold,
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

type StoreWidgetAccount = {
  slot: string;
  accountName: string;
  storeExpiresAt?: number;
  offers: { id: string; name: string; price: string; image?: string }[];
};

type StoreWidgetProps = {
  updatedAt: number;
  activeSlot: string;
  accounts: StoreWidgetAccount[];
};

type StoreWidgetConfiguration = {
  account: string;
};

const OutpostStoreWidget = (
  props: StoreWidgetProps,
  environment: WidgetEnvironment<StoreWidgetConfiguration>,
) => {
  'widget';
  const selected = environment.configuration?.account || props.activeSlot || 'active';
  const account =
    (selected === 'active'
      ? props.accounts.find((entry) => entry.slot === props.activeSlot)
      : props.accounts.find((entry) => entry.slot === selected)) ?? props.accounts[0];
  const compact = environment.widgetFamily === 'systemSmall';
  const lockscreen = environment.widgetFamily?.startsWith('accessory') === true;
  const visibleOffers = account?.offers.slice(0, lockscreen ? 1 : compact ? 2 : 4) ?? [];
  const expires = account?.storeExpiresAt ? new Date(account.storeExpiresAt) : undefined;

  if (!account) {
    return (
      <VStack
        alignment="center"
        spacing={6}
        modifiers={[
          containerBackground('#101014', 'widget'),
          padding({ all: 14 }),
          frame({ maxWidth: 1000, maxHeight: 1000 }),
          widgetURL('outpost://store'),
        ]}>
        <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), foregroundStyle('#FFFFFF')]}>
          Outpost
        </Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#9AA0AA'), lineLimit(2)]}>
          Sign in to see the daily shop
        </Text>
      </VStack>
    );
  }

  if (lockscreen) {
    const offer = visibleOffers[0];
    return (
      <VStack
        alignment="center"
        spacing={3}
        modifiers={[padding({ all: 4 }), frame({ maxWidth: 1000, maxHeight: 1000 }), widgetURL('outpost://store')]}>
        {offer?.image ? (
          <Image
            uiImage={offer.image}
            modifiers={[resizable(), aspectRatio({ contentMode: 'fit' }), frame({ maxWidth: 34, maxHeight: 24 })]}
          />
        ) : null}
        <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle('#FFFFFF'), lineLimit(1)]}>
          {offer?.price || 'Shop'}
        </Text>
        {expires ? <Text date={expires} dateStyle="relative" modifiers={[font({ size: 8 }), foregroundStyle('#B8BDC7')]} /> : null}
      </VStack>
    );
  }

  return (
    <VStack
      alignment="leading"
      spacing={compact ? 7 : 8}
      modifiers={[
        containerBackground('#101014', 'widget'),
        padding({ all: compact ? 11 : 13 }),
        frame({ maxWidth: 1000, maxHeight: 1000, alignment: 'topLeading' }),
        widgetURL('outpost://store'),
      ]}>
      <HStack alignment="center" spacing={6} modifiers={[frame({ maxWidth: 1000 })]}>
        <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle('#FF4655'), bold()]}>
          DAILY SHOP
        </Text>
        <Spacer />
        <Text modifiers={[font({ size: 9 }), foregroundStyle('#8D939E'), lineLimit(1)]}>
          {account.accountName}
        </Text>
      </HStack>
      {visibleOffers.length ? (
        visibleOffers.map((offer) => (
          <HStack key={offer.id} alignment="center" spacing={8} modifiers={[frame({ maxWidth: 1000 })]}>
            {offer.image ? (
              <Image
                uiImage={offer.image}
                modifiers={[
                  resizable(),
                  aspectRatio({ contentMode: 'fit' }),
                  frame({ width: compact ? 35 : 42, height: compact ? 21 : 25 }),
                ]}
              />
            ) : null}
            <Text modifiers={[font({ size: compact ? 11 : 12, weight: 'medium' }), foregroundStyle('#FFFFFF'), lineLimit(1)]}>
              {offer.name}
            </Text>
            <Spacer />
            <Text modifiers={[font({ size: compact ? 10 : 11, weight: 'semibold', design: 'rounded' }), foregroundStyle('#FF8B95'), lineLimit(1)]}>
              {offer.price}
            </Text>
          </HStack>
        ))
      ) : (
        <Text modifiers={[font({ size: 12 }), foregroundStyle('#9AA0AA'), lineLimit(2)]}>
          Shop is still loading
        </Text>
      )}
      <Spacer />
      {expires ? (
        <HStack alignment="center" spacing={4}>
          <Text modifiers={[font({ size: 9 }), foregroundStyle('#747B87')]}>Resets</Text>
          <Text date={expires} dateStyle="relative" modifiers={[font({ size: 9, weight: 'medium' }), foregroundStyle('#AEB4BF'), lineLimit(1)]} />
        </HStack>
      ) : null}
    </VStack>
  );
};

export default createWidget<StoreWidgetProps, StoreWidgetConfiguration>(
  'OutpostStoreWidget',
  OutpostStoreWidget,
);
