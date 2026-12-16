import type { AssetManifestEntry, CharacterOutfit } from '@bla/game-models';
import { ASSET_MANIFEST as SHEET_MANIFEST } from './asset-manifest.generated';
import { JOHN_MANIFEST } from './john-manifest.generated';
import { STATIONS_MANIFEST } from './stations-manifest.generated';
import { REWARDS_MANIFEST } from './rewards-manifest.generated';
import { EXTRAS_MANIFEST } from './extras-manifest.generated';
import { AVATARS_MANIFEST } from './avatars-manifest.generated';
import { BUSTS_MANIFEST } from './busts-manifest.generated';

/**
 * All prepared assets: the LearnQuest sheet + John's character sheet + the stations sheet + the rewards sheet + extras (cowboy walk, mini-game props) + participant avatars.
 * Later sheets win when they produce the same id (the stations sheet replaces smaller crops).
 */
export const ASSET_MANIFEST: readonly AssetManifestEntry[] = [
  ...new Map(([...SHEET_MANIFEST, ...JOHN_MANIFEST, ...STATIONS_MANIFEST, ...REWARDS_MANIFEST, ...EXTRAS_MANIFEST, ...AVATARS_MANIFEST, ...BUSTS_MANIFEST] as AssetManifestEntry[]).map((a) => [a.id, a])).values(),
];

const BY_ID = new Map<string, AssetManifestEntry>(ASSET_MANIFEST.map((a) => [a.id, a]));

export function assetById(id: string): AssetManifestEntry {
  const a = BY_ID.get(id);
  if (!a) throw new Error(`Unknown asset id: ${id}`);
  return a;
}

export const hasAsset = (id: string): boolean => BY_ID.has(id);

export function assetsForScene(scene: string): AssetManifestEntry[] {
  return ASSET_MANIFEST.filter((a) => a.scene === scene);
}

export type JohnExpression = 'smile' | 'happy' | 'laugh' | 'wink' | 'surprised' | 'thinking';

/** John's expression portrait for an outfit. */
export const johnFace = (expr: JohnExpression, outfit: CharacterOutfit = 'formal'): string => `/assets/characters/john/${outfit}/expressions/${expr}.png`;
