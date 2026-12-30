// The story: six missions, played in order. Pure, so tests can check it.
import { items, type ItemId } from "./items.ts";
import type { Save } from "./save.ts";

export const HOME_PRICE = 3000; // dirhams
/** `needs` is the vehicle without which the mission cannot be done. */
export const missions = [
  { id: "abra", text: "Take the abra across Dubai Creek", reward: 10 },
  { id: "shift", text: "Finish a shift at Creek Chicken", reward: 20 },
  { id: "tour", text: "Deliver karak from all four stalls", reward: 50 },
  { id: "roof", text: "Land on the roof of Palm Garden I with the jet booster", reward: 150, needs: "jet" },
  { id: "race", text: "Race your car around the ring road", reward: 300, needs: "car" },
  { id: "home", text: `Buy an apartment in Seagull Towers for ${HOME_PRICE} Dhs`, reward: 0 },
] as const satisfies { id: string; text: string; reward: number; needs?: ItemId }[];
export type MissionId = (typeof missions)[number]["id"];

/** The mission being played, or undefined after the last. `missing` is the vehicle to buy first. */
export function current(save: Save) {
  const m = missions[save.mission], needs = m && "needs" in m ? items.find(i => i.id === m.needs) : undefined;
  return m && { ...m, missing: needs && !save.owned.includes(needs.id) ? needs : undefined };
}

/** One line about what to do now. */
export function brief(save: Save) {
  const m = current(save);
  if (!m) return "";
  const progress = m.id === "tour" ? ` (${save.tour.length} of 4)` : "";
  return `Mission ${save.mission + 1} of ${missions.length}: ${m.text}${progress}${m.missing ? `. First buy the ${m.missing.name.toLowerCase()} (${m.missing.price} Dhs)` : ""}`;
}

/** Ends mission `id` and pays for it. Returns the message to show, or "" when another mission is being played. */
export function complete(save: Save, id: MissionId) {
  if (current(save)?.id !== id) return "";
  const { reward } = missions[save.mission++];
  save.wallet += reward;
  return save.mission === missions.length ? "Welcome home! You finished every mission" : `Mission complete! +${reward} Dhs`;
}
