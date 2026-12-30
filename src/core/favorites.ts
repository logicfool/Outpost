import type { CatalogItem } from './types';
import { array, object, text } from './validation';

export function normalizeFavoriteIds(raw: unknown): Set<string> {
  const root = object(raw),
    content = root.FavoritedContent;
  const ids = new Set<string>();
  if (Array.isArray(content))
    for (const value of array(content)) {
      const id = text(object(value).ItemID);
      if (id) ids.add(id.toLowerCase());
    }
  else
    for (const [key, value] of Object.entries(object(content))) {
      const id = text(object(value).ItemID, key);
      if (id) ids.add(id.toLowerCase());
    }
  return ids;
}
export function itemFavorited(item: CatalogItem, ids: ReadonlySet<string>): boolean {
  return Boolean(
    ids.has(item.id.toLowerCase()) ||
      ids.has(item.canonicalId.toLowerCase()) ||
      item.levels?.some((level) => ids.has(level.id.toLowerCase())) ||
      item.chromas?.some((chroma) => ids.has(chroma.id.toLowerCase())),
  );
}
