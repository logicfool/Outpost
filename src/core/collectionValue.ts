import type { Catalog, CatalogItem, HistoryEntry, Store } from './types';
import { hydrateItem } from './catalog';
import { editionListPrice, observedSkinPrices } from './skinPricing';

type SkinSource = 'Battle Pass' | 'Agent Gear' | 'Event Reward' | 'Default';
export type CollectionValueEntry = {
  item: CatalogItem;
} & ({ vp: number; source?: never } | { vp?: never; source?: SkinSource });

function rewardSources(catalog: Catalog) {
  const sources = new Map<string, SkinSource>();
  for (const contract of Object.values(catalog.contracts)) {
    const relation = contract.relationType?.toLowerCase();
    const source =
      relation === 'season'
        ? 'Battle Pass'
        : relation === 'agent'
          ? 'Agent Gear'
          : relation === 'event'
            ? 'Event Reward'
            : undefined;
    if (!source) continue;
    for (const level of contract.levels) {
      if (!level.rewardId || level.rewardType?.toLowerCase() !== 'equippableskinlevel') continue;
      const rewardId = level.rewardId.toLowerCase();
      const id = catalog.items[rewardId]?.canonicalId.toLowerCase() ?? rewardId;
      sources.set(id, source);
    }
  }
  return sources;
}

export function collectionValue(
  owned: CatalogItem[],
  store?: Store,
  history: HistoryEntry[] = [],
  catalog?: Catalog,
) {
  const known = observedSkinPrices(store, history, catalog);
  const sources = catalog ? rewardSources(catalog) : new Map<string, SkinSource>();
  const ownedSkins = new Map<string, CatalogItem>();
  for (const ownedItem of owned) {
    const item = catalog ? hydrateItem(catalog, ownedItem) : ownedItem;
    if (item.kind !== 'skin') continue;
    const id = item.canonicalId.toLowerCase();
    if (!ownedSkins.has(id)) ownedSkins.set(id, catalog?.items[id] ?? { ...item, id });
  }
  let value = 0;
  let priced = 0;
  const items: CollectionValueEntry[] = [];
  for (const [id, item] of ownedSkins) {
    const source = item.isDefault
      ? 'Default'
      : sources.get(id) ??
        sources.get(item.id.toLowerCase()) ??
        item.levels?.map((level) => sources.get(level.id.toLowerCase())).find(Boolean);
    const vp = source ? undefined : (known.get(id) ?? editionListPrice(item));
    if (vp !== undefined) {
      value += vp;
      priced++;
      items.push({ item, vp });
    } else {
      items.push({ item, source });
    }
  }
  items.sort((a, b) => a.item.name.localeCompare(b.item.name));
  return { value, priced, owned: items.length, items };
}
