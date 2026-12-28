import { items, type ItemId } from "./items.ts";

export type Save = { wallet: number; owned: ItemId[]; photos: string[] };
const KEY = "creek-harbour";

/** Reads stored progress; anything missing or damaged starts a new game with 10 dirhams. */
export function parse(text: string | null): Save {
  try {
    const s = JSON.parse(text ?? "");
    if (Number.isSafeInteger(s.wallet) && s.wallet >= 0 && Array.isArray(s.owned) && Array.isArray(s.photos))
      return { wallet: s.wallet, owned: items.map(i => i.id).filter(id => s.owned.includes(id)), photos: s.photos };
  } catch {}
  return { wallet: 10, owned: [], photos: [] };
}
// Storage can be switched off in the browser; the game then plays on without saving.
export const load = () => {
  try { return parse(localStorage.getItem(KEY)); } catch { return parse(null); }
};
export const store = (s: Save) => {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
};
export const loadMuted = () => {
  try { return localStorage.getItem(KEY + "-muted") === "true"; } catch { return false; }
};
export const storeMuted = (v: boolean) => {
  try { localStorage.setItem(KEY + "-muted", String(v)); } catch {}
};
