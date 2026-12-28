import { createSignal, For, onCleanup, Show } from "solid-js";
import type { ItemId } from "~/game/items";
import { labels, stick, stickKeys } from "~/game/touch";

const key = (code: string, down: boolean) => dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code }));
export const tap = (code: string) => { key(code, true); key(code, false); };

/** Fills the screen and turns it sideways where the browser can. iPhones cannot: there the rotate notice asks the player. */
export async function goLandscape() {
  try {
    await document.documentElement.requestFullscreen();
    await screen.orientation.lock("landscape");
  } catch { /* unsupported or refused */ }
}

const needs: Record<string, ItemId> = { KeyR: "scooter", KeyJ: "jet", KeyT: "car", KeyB: "boat" };

/** Stick and buttons for touch screens. Dragging the view itself looks around, see game.ts. */
export function TouchControls(props: { owned: ItemId[] }) {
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
      <div class="pad">
        <For each={Object.entries(labels)}>{([code, label]) => (
          <Show when={!needs[code] || props.owned.includes(needs[code])}>
            <button onPointerDown={() => key(code, true)} onPointerUp={() => key(code, false)} onPointerCancel={() => key(code, false)}>{label}</button>
          </Show>
        )}</For>
      </div>
    </div>
  );
}
