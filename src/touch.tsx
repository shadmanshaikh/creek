import { createSignal, For, onCleanup, Show } from "solid-js";
import type { ItemId } from "~/game/items";
import { labels, stick, stickKeys } from "~/game/touch";

const key = (code: string, down: boolean) => dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code }));
export const tap = (code: string) => { key(code, true); key(code, false); };

/** Fills the screen and turns it sideways where the browser can. iPhones cannot: there the rotate notice asks the player. */
export async function goLandscape() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await screen.orientation.lock("landscape");
  } catch { /* unsupported or refused */ }
}

const needs: Record<string, ItemId> = { KeyR: "scooter", KeyJ: "jet", KeyT: "car", KeyB: "boat" };

/** What the pause menu offers on touch screens: camera, flying and the vehicles owned. */
export const Actions = (props: { owned: ItemId[]; done(): void }) => (
  <For each={Object.entries(labels)}>{([code, label]) => (
    <Show when={!needs[code] || props.owned.includes(needs[code])}>
      <button onClick={() => { tap(code); props.done(); }}>{label}</button>
    </Show>
  )}</For>
);

/** Stick for touch screens, and a thrust button while the jet booster is on. Dragging the view itself looks around, see game.ts. */
export function TouchControls(props: { jet: boolean }) {
  const [knob, setKnob] = createSignal([0, 0]);
  const push = (x: number, y: number) => {
    const held = stick(x, y), k = 1 / Math.max(1, Math.hypot(x, y));
    for (const code of stickKeys) key(code, held.includes(code));
    setKnob([x * k, y * k]);
  };
  const drag = (e: PointerEvent & { currentTarget: HTMLElement }) => {
    if (!e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    push(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const release = () => push(0, 0);
  onCleanup(() => dispatchEvent(new Event("blur"))); // lets go of every key still held

  return (
    <div class="touch" onContextMenu={e => e.preventDefault()}>
      <div class="stick" role="group" aria-label="Move" onPointerDown={drag} onPointerMove={drag} onPointerUp={release} onPointerCancel={release}>
        <div style={{ transform: `translate(${knob()[0] * 45}px, ${knob()[1] * 45}px)` }} />
      </div>
      <Show when={props.jet}>
        <button class="up" onPointerDown={() => key("Space", true)} onPointerUp={() => key("Space", false)} onPointerCancel={() => key("Space", false)}>Up</button>
      </Show>
    </div>
  );
}
