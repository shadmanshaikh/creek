/** What the marina shop sells, with a hint for owners. Free of three.js, so the page can list it before the game loads. */
export const items = [
  { id: "scooter", name: "Scooter", price: 100, use: "Press R to ride" },
  { id: "jet", name: "Jet booster", price: 400, use: "Press J, hold Space" },
  { id: "car", name: "Car", price: 1000, use: "Press T to drive" },
  { id: "boat", name: "Boat", price: 2500, use: "Press B by the water" },
] as const;
export type ItemId = (typeof items)[number]["id"];

/** Wallet and belongings after buying item `i`, or null when it is unaffordable, already owned or not for sale. */
export function purchase(i: number, wallet: number, owned: readonly ItemId[]) {
  const item = items[i];
  return item && wallet >= item.price && !owned.includes(item.id) ? { wallet: wallet - item.price, owned: [...owned, item.id] } : null;
}

/** Wallet and belongings after typing a cheat code, or null when there is no such code. */
export function cheat(code: string, wallet: number, owned: ItemId[]) {
  switch (code.trim().toUpperCase()) {
    case "MONEY": return { wallet: wallet + 1000, owned };
    case "GARAGE": return { wallet, owned: items.map(i => i.id) };
    default: return null;
  }
}
