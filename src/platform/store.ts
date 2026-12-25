import type { Save } from '../core/save';

/**
 * Everything about making money goes through this file.
 *
 * The game only ever talks to a `StoreProvider`. Today that is `closedStore`, which sells
 * nothing and shows no ads, and the game hides every shop button and ad offer because of it.
 * To start earning, write a provider backed by the App Store and an ad network and return it
 * from `createStore()`. No other file has to change. See docs/MONETIZATION.md.
 */

export type ProductId = 'skip_ads' | 'jelly_small' | 'jelly_large' | 'starter' | 'skin_rose' | 'skin_slate';
export type AdPlace = 'revive' | 'double_jelly';

export interface Product {
  name: string;
  blurb: string;
  /** `forever` items can be restored on a new phone. `once` items are used up. */
  kind: 'forever' | 'once';
  jelly?: number;
  skin?: string;
}

export const CATALOG: Record<ProductId, Product> = {
  starter: { name: 'Starter hive', blurb: '300 royal jelly and the Rose hive', kind: 'forever', jelly: 300, skin: 'rose' },
  skip_ads: { name: 'Skip every ad', blurb: 'Collect ad bonuses without watching', kind: 'forever' },
  jelly_small: { name: 'Jar of jelly', blurb: '150 royal jelly', kind: 'once', jelly: 150 },
  jelly_large: { name: 'Barrel of jelly', blurb: '900 royal jelly', kind: 'once', jelly: 900 },
  skin_rose: { name: 'Rose hive', blurb: 'A new look for your hive', kind: 'forever', skin: 'rose' },
  skin_slate: { name: 'Slate hive', blurb: 'A new look for your hive', kind: 'forever', skin: 'slate' },
};

export interface Purchase { id: ProductId; /** Unique transaction id from the App Store. */ receipt: string }

export interface StoreProvider {
  /** What is on sale now, with the price text the App Store gives for the player's country. */
  products(): Promise<{ id: ProductId; price: string }[]>;
  /** Resolves to null if the player backs out. */
  buy(id: ProductId): Promise<Purchase | null>;
  restore(): Promise<Purchase[]>;
  adReady(place: AdPlace): boolean;
  /** Resolves true only if the player watched far enough to earn the reward. */
  showAd(place: AdPlace): Promise<boolean>;
}

export const closedStore: StoreProvider = {
  products: async () => [],
  buy: async () => null,
  restore: async () => [],
  adReady: () => false,
  showAd: async () => false,
};

/** Practice store for development. It charges nothing. Open the dev build with `?store=test`. */
export function practiceStore(): StoreProvider {
  let n = Date.now();
  return {
    products: async () => (Object.keys(CATALOG) as ProductId[]).map((id) => ({ id, price: 'Test' })),
    buy: async (id) => ({ id, receipt: `test-${n++}` }),
    restore: async () => [],
    adReady: () => true,
    showAd: async () => { await new Promise((r) => setTimeout(r, 600)); return true; },
  };
}

export function createStore(): StoreProvider {
  if (import.meta.env.DEV && new URLSearchParams(location.search).get('store') === 'test') return practiceStore();
  return closedStore;
}

/** Hands over what was paid for. Safe to call twice with the same purchase. */
export function grant(save: Save, p: Purchase): boolean {
  const item = CATALOG[p.id];
  if (!item || save.receipts.includes(p.receipt)) return false;
  if (item.kind === 'forever' && save.owned.includes(p.id)) return false;
  save.receipts.push(p.receipt);
  if (item.kind === 'forever') save.owned.push(p.id);
  if (item.jelly) save.jelly += item.jelly;
  if (item.skin) save.skin = item.skin;
  return true;
}

export const ownsSkin = (save: Save, skin: string) =>
  skin === 'straw' || save.owned.some((id) => CATALOG[id as ProductId]?.skin === skin);

/** An ad bonus can be offered if an ad is loaded, or if the player paid to skip ads. */
export const bonusReady = (save: Save, store: StoreProvider, place: AdPlace) =>
  save.owned.includes('skip_ads') || store.adReady(place);
export const claimBonus = async (save: Save, store: StoreProvider, place: AdPlace) =>
  save.owned.includes('skip_ads') || store.showAd(place);
