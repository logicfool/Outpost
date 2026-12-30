import type { Account, Snapshot } from './types';

export type HomeWidgetAccountSnapshot = {
  slot: string;
  accountId: string;
  accountName: string;
  rankName: string;
  rr?: number;
  record?: string;
  rankImage?: string;
  storeExpiresAt?: number;
  offers: { id: string; name: string; price: string; image?: string }[];
};

export type HomeWidgetPayload = {
  updatedAt: number;
  activeSlot: string;
  accounts: HomeWidgetAccountSnapshot[];
};

function priceText(offer: { prices?: { amount: number; symbol: string }[] }): string {
  const price = offer.prices?.[0];
  return price ? `${price.amount.toLocaleString()} ${price.symbol}` : '';
}

/** Builds the compact account snapshots sent through the widget timeline. */
export function buildHomeWidgetPayload(
  accounts: Account[],
  snapshots: Record<string, Snapshot | null>,
  activeId?: string,
  images: Record<string, string | undefined> = {},
): HomeWidgetPayload {
  const rows = accounts
    .slice()
    .sort((a, b) => (a.addedAt ?? 0) - (b.addedAt ?? 0))
    .slice(0, 10)
    .map((account, index) => {
    const snapshot = snapshots[account.puuid],
      store = snapshot?.store.status === 'ready' ? snapshot.store.data : undefined,
      rank = snapshot?.rank.status === 'ready' ? snapshot.rank.data : undefined;
    const offers = (store?.daily ?? []).slice(0, 4).map((offer) => ({
      id: offer.id,
      name: offer.item.name,
      price: priceText(offer),
      ...(offer.item.image && images[offer.item.image] ? { image: images[offer.item.image]! } : {}),
    }));
    const wins = typeof rank?.wins === 'number' ? rank.wins : undefined,
      games = typeof rank?.games === 'number' ? rank.games : undefined,
      losses = wins !== undefined && games !== undefined ? Math.max(0, games - wins) : undefined;
    return {
      slot: `account${index + 1}`,
      accountId: account.puuid,
      accountName: account.gameName || 'Account',
      rankName: rank?.name ?? 'Rank unavailable',
      ...(typeof rank?.rr === 'number' ? { rr: rank.rr } : {}),
      ...(wins !== undefined && losses !== undefined ? { record: `${wins}W ${losses}L` } : {}),
      ...(rank?.image && images[rank.image] ? { rankImage: images[rank.image]! } : {}),
      ...(store?.dailyExpiresAt ? { storeExpiresAt: store.dailyExpiresAt } : {}),
      offers,
    };
  });
  const activeIndex = rows.findIndex((row) => row.accountId === activeId);
  return {
    updatedAt: Date.now(),
    activeSlot: rows[activeIndex]?.slot ?? rows[0]?.slot ?? 'account1',
    accounts: rows,
  };
}
