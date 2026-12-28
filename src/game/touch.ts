// Touch controls send the keys the game already listens to. Pure, so tests can check them.
/** On-screen buttons by key code, from the bottom right corner. */
export const labels = { KeyE: "Use", Space: "Up", KeyC: "Down", KeyV: "Camera", KeyF: "Fly", KeyR: "Scooter", KeyJ: "Jet", KeyT: "Car", KeyB: "Boat" };

/** Rewords a keyboard hint for the on-screen buttons. */
export const touchHint = (text: string) => text
  .replace("Press Esc, then click", "Tap")
  .replace(/Press ([A-Z])\b/, (all, k) => { const name = labels[`Key${k}` as keyof typeof labels]; return name ? `Tap ${name}` : all; })
  .replace("hold Space", `hold ${labels.Space}`);

export const stickKeys = ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft"];
/** Keys held by a stick pushed to (x, y), where 1 is the rim and y points down. The rim runs. */
export function stick(x: number, y: number) {
  const far = Math.hypot(x, y), k = far * 0.38; // 0.38 = sin 22.5°, which makes eight equal directions
  if (far < 0.25) return [];
  return [y < -k && "KeyW", x < -k && "KeyA", y > k && "KeyS", x > k && "KeyD", far > 0.9 && "ShiftLeft"].filter(c => c !== false);
}
