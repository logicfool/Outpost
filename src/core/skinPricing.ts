import type { Catalog, CatalogItem, HistoryEntry, Store, StoreOffer } from './types';
import { hydrateItem } from './catalog';
import { CURRENCIES } from './normalize';

export type SkinPrice = { vp: number; exact: boolean };
const EDITION_LIST_PRICE: Record<string, number> = {
  select: 875,
  deluxe: 1275,
  premium: 1775,
  exclusive: 2175,
  ultra: 2475,
};
const offerPrice = (offer: StoreOffer) => {
  const prices = offer.originalPrices?.length ? offer.originalPrices : offer.prices;
  if (prices.length !== 1 || prices[0]?.currencyId.toLowerCase() !== CURRENCIES.VP)
    return undefined;
  const amount = prices[0].amount;
  return Number.isFinite(amount) && amount > 0 ? amount : undefined;
};
export function editionListPrice(item: CatalogItem): number | undefined {
  return item.rarity ? EDITION_LIST_PRICE[item.rarity.toLowerCase()] : undefined;
}
/** Highest exact VP price observed in the live shop, bundles, Night Market, or saved rotations. */
export function observedSkinPrices(
  store?: Store,
  history: readonly HistoryEntry[] = [],
  catalog?: Catalog,
): Map<string, number> {
  const known = new Map<string, number>();
  const offers = [
    ...(store?.daily ?? []),
    ...(store?.nightMarket?.offers ?? []),
    ...(store?.bundles.flatMap((bundle) => bundle.offers) ?? []),
    ...history.flatMap((entry) => entry.offers),
  ];
  for (const offer of offers) {
    const price = offerPrice(offer);
    const item = catalog?.items[offer.item.id.toLowerCase()] ?? offer.item;
    if (price === undefined || item.kind !== 'skin') continue;
    const key = item.canonicalId.toLowerCase();
    known.set(key, Math.max(price, known.get(key) ?? 0));
  }
  return known;
}
export function skinPrice(item: CatalogItem, observed?: Map<string, number>): SkinPrice | undefined {
  if (item.kind !== 'skin' && item.kind !== 'chroma') return undefined;
  const exact = observed?.get(item.canonicalId.toLowerCase());
  if (exact !== undefined) return { vp: exact, exact: true };
  const list = editionListPrice(item);
  return list === undefined ? undefined : { vp: list, exact: false };
}
export function shopStats(
  item: CatalogItem,
  history: readonly HistoryEntry[],
  catalog?: Catalog,
): { appearances: number; lastSeenAt?: number } {
  const canonical = (catalog ? hydrateItem(catalog, item) : item).canonicalId.toLowerCase();
  let appearances = 0,
    lastSeenAt: number | undefined;
  for (const entry of history) {
    const found = entry.offers.some((offer) => {
      const seen = catalog?.items[offer.item.id.toLowerCase()] ?? offer.item;
      return seen.canonicalId.toLowerCase() === canonical;
    });
    if (!found) continue;
    appearances++;
    lastSeenAt = Math.max(lastSeenAt ?? 0, entry.observedAt);
  }
  return { appearances, ...(lastSeenAt ? { lastSeenAt } : {}) };
}

export type SkinSort = 'rarity' | 'name' | 'weapon' | 'price';
export const SKIN_RARITIES = ['Select', 'Deluxe', 'Premium', 'Ultra', 'Exclusive'] as const;
export function rarityRank(item: CatalogItem): number {
  const index = SKIN_RARITIES.findIndex(
    (rarity) => rarity.toLowerCase() === item.rarity?.toLowerCase(),
  );
  return index === -1 ? -1 : index + 1;
}
export function sortCollectionItems(
  input: readonly CatalogItem[],
  sort: SkinSort,
  prices?: Map<string, number>,
): CatalogItem[] {
  const items = [...input];
  const price = (item: CatalogItem) => skinPrice(item, prices)?.vp ?? -1;
  items.sort((a, b) => {
    if (sort === 'price') return price(b) - price(a) || a.name.localeCompare(b.name);
    if (sort === 'weapon')
      return (
        (a.weapon ?? '').localeCompare(b.weapon ?? '') ||
        rarityRank(b) - rarityRank(a) ||
        a.name.localeCompare(b.name)
      );
    if (sort === 'rarity')
      return (
        rarityRank(b) - rarityRank(a) ||
        (a.weapon ?? '').localeCompare(b.weapon ?? '') ||
        a.name.localeCompare(b.name)
      );
    return a.name.localeCompare(b.name);
  });
  return items;
}
