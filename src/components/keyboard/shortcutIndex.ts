// src/components/keyboard/shortcutIndex.ts
import type { CatalogItem, KeyChord, Modifier, Platform } from '../../data/types';
import { CATALOG } from '../../data/catalog';
import { parseChords, platformVariant } from '../../lib/keys';
import { ALL_KEYS } from './layout';

export type ShortcutHit = { item: CatalogItem; chord: KeyChord };

/** Codes of the physical keys we actually render — a chord is only usable if
 * it lands on one of these. Anything else is prose the parser mis-read. */
const VALID_CODES: Set<string> = new Set(ALL_KEYS.map((k) => k.code));

/**
 * Resolve the chords for one shortcut item on a given platform.
 *
 * A platform-conditional binding ("Cmd+Esc (Mac) or Ctrl+Esc (Windows/Linux)")
 * takes precedence and resolves to ⌘ on mac, Ctrl on Windows/Linux — otherwise
 * we'd fall back to the item's prose name, which parses to a bare Esc and drops
 * the modifier. After that, the `name` (most items ARE their chord, e.g.
 * "Ctrl+R"), then `syntax` as a fallback for descriptively-named items
 * ("Open conversation in editor" → syntax "v …"). Only chords that land on a
 * real physical key are kept, which discards garbage parses and drives the
 * fallback ordering.
 */
function chordsForItem(
  item: CatalogItem,
  platform: Platform,
  valid: Set<string>,
): KeyChord[] {
  const sources = [item.name, item.syntax].filter(
    (s): s is string => typeof s === 'string' && s.length > 0,
  );
  const variants: string[] = [];
  const raw: string[] = [];
  for (const src of sources) {
    const pv = platformVariant(src, platform);
    if (pv) variants.push(pv);
    else raw.push(src);
  }
  for (const text of [...variants, ...raw]) {
    const chords = parseChords(text).filter((c) => valid.has(c.key));
    if (chords.length > 0) return chords;
  }
  return [];
}

export function buildShortcutIndex(
  items: CatalogItem[],
  platform: Platform = 'win',
  valid: Set<string> = VALID_CODES,
): Record<string, ShortcutHit[]> {
  const index: Record<string, ShortcutHit[]> = {};
  for (const item of items) {
    if (item.category !== 'shortcut') continue;
    for (const chord of chordsForItem(item, platform, valid)) {
      (index[chord.key] ??= []).push({ item, chord });
    }
  }
  return index;
}

export interface ShortcutBundle {
  index: Record<string, ShortcutHit[]>;
  allHits: ShortcutHit[];
  modsUsed: Set<Modifier>;
  hitsForModifier: (mod: Modifier) => ShortcutHit[];
  hitsForKeyCode: (code: string) => ShortcutHit[];
}

/** Everything the visualizer needs for one platform, computed together. */
export function buildShortcutBundle(
  items: CatalogItem[],
  platform: Platform,
): ShortcutBundle {
  const index = buildShortcutIndex(items, platform);
  const allHits = Object.values(index).flat();
  const modsUsed = new Set<Modifier>(allHits.flatMap((h) => h.chord.mods));
  return {
    index,
    allHits,
    modsUsed,
    hitsForModifier: (mod) => allHits.filter((h) => h.chord.mods.includes(mod)),
    hitsForKeyCode: (code) => index[code] ?? [],
  };
}

// --- Default (Windows) bundle: back-compat exports over the real CATALOG. ---
const DEFAULT_BUNDLE: ShortcutBundle = buildShortcutBundle(CATALOG, 'win');

export const SHORTCUT_INDEX: Record<string, ShortcutHit[]> = DEFAULT_BUNDLE.index;

/** Every hit across the entire index, flat. */
export const ALL_HITS: ShortcutHit[] = DEFAULT_BUNDLE.allHits;

/** Union of all modifier keys used across every chord. */
export const MODS_USED: Set<Modifier> = DEFAULT_BUNDLE.modsUsed;

/** Hits whose chord includes the given modifier. */
export function hitsForModifier(mod: Modifier): ShortcutHit[] {
  return DEFAULT_BUNDLE.hitsForModifier(mod);
}

/** Hits indexed under a given key code (same as SHORTCUT_INDEX[code] ?? []). */
export function hitsForKeyCode(code: string): ShortcutHit[] {
  return DEFAULT_BUNDLE.hitsForKeyCode(code);
}
