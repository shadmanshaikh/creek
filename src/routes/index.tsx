import { Title } from "@solidjs/meta";
import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { items, type ItemId } from "~/game/items";
import { loadMuted, storeMuted } from "~/game/save";
import { touchHint } from "~/game/touch";
import { keepOffline } from "~/offline";
import { Actions, goLandscape, tap, TouchControls } from "~/touch";

/** Pixel-art shopfront with a striped awning. */
const ShopIcon = () => (
  <svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#f0dfb8" d="M2 7h12v8H2z" />
    <path fill="#e0483a" d="M1 2h14v2h1v3h-1v1h-2V7h-2v1H9V7H7v1H5V7H3v1H1V7H0V4h1z" />
    <path fill="#fff" d="M3 2h2v5H3zM7 2h2v5H7zM11 2h2v5h-2z" />
    <path fill="#7a4a28" d="M9 9h4v6H9z" />
    <path fill="#ffd24a" d="M10 12h1v1h-1z" />
    <path fill="#4f9ec4" d="M3 9h5v4H3z" />
    <path fill="#c9ecf7" d="M4 10h1v1H4zM5 9h1v1H5z" />
  </svg>
);
/** Pixel-art leather wallet with a banknote sticking out. */
const WalletIcon = () => (
  <svg viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label="Wallet">
    <path fill="#6fbf73" d="M3 1h10v4H3z" />
    <path fill="#d8f0c8" d="M7 2h2v2H7z" />
    <path fill="#b8733a" d="M1 4h13v11H1z" />
    <path fill="#e0a060" d="M1 4h13v1H1z" />
    <path fill="#7a4a28" d="M1 14h13v1H1zM9 7h6v5H9z" />
    <path fill="#ffd24a" d="M11 9h2v1h-2z" />
  </svg>
);
const PlayIcon = () => (
  <svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#fff" d="M3 1h3v1h2v2h2v2h2v1h2v2h-2v1h-2v2H8v2H6v1H3z" />
  </svg>
);
const LockIcon = () => (
  <svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <path fill="#d5d5d5" d="M5 1h6v1h1v5h-2V3H6v4H4V2h1z" />
    <path fill="#ffd24a" d="M3 7h10v8H3z" />
    <path fill="#5a4310" d="M7 9h2v4H7z" />
  </svg>
);

export default function Home() {
  let canvas!: HTMLCanvasElement, minimap!: HTMLCanvasElement, cheats!: HTMLDialogElement, code!: HTMLInputElement;
  let game: { stop(): void; setThird(v: boolean): void; setMuted(v: boolean): void; buy(i: number): void; cheat(code: string): boolean; shopPictures: string[] } | undefined;
  const [status, setStatus] = createSignal<"loading" | "ready" | "playing" | "failed">("loading");
  const [zone, setZone] = createSignal("");
  const [prompt, setPrompt] = createSignal("");
  const [job, setJob] = createSignal("");
  const [wallet, setWallet] = createSignal<number>();
  const [shopping, setShopping] = createSignal(false);
  const [owned, setOwned] = createSignal<ItemId[]>([]);
  const [third, setThird] = createSignal(true);
  const [touch, setTouch] = createSignal(false);
  const [canTurn, setCanTurn] = createSignal(false);
  const [install, setInstall] = createSignal(false);
  const hint = (text: string) => (touch() ? touchHint(text) : text);
  const play = () => {
    setShopping(false);
    if (!touch()) return canvas.requestPointerLock();
    setStatus("playing");
  };
  const [cheated, setCheated] = createSignal("");
  const openCheats = () => {
    setCheated("");
    cheats.showModal();
  };
  const toggleView = () => setThird(v => !v);
  const [muted, setMuted] = createSignal(false);
  const toggleSound = () => storeMuted(setMuted(v => !v));

  onMount(() => {
    let gone = false;
    setMuted(loadMuted());
    setTouch(matchMedia("(pointer: coarse)").matches);
    setCanTurn(document.fullscreenEnabled && "lock" in screen.orientation);
    setInstall(touch() && !document.fullscreenEnabled && !matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches);
    // Any tap hides the browser bars, also after the player swiped them back in.
    const tapped = () => { if (!document.fullscreenElement || innerHeight > innerWidth) goLandscape(); };
    if (touch()) document.addEventListener("pointerup", tapped);
    onCleanup(() => document.removeEventListener("pointerup", tapped));
    onCleanup(() => {
      gone = true;
      game?.stop();
    });
    createEffect(() => {
      const v = third();
      if (status() !== "loading") game?.setThird(v);
    });
    createEffect(() => {
      const v = muted();
      if (status() !== "loading") game?.setMuted(v);
    });
    // Browser only: three.js and the canvas textures cannot run on the server.
    import("~/game/game")
      .then(({ startGame }) => {
        if (gone) return;
        game = startGame(canvas, minimap, { zone: setZone, prompt: setPrompt, job: setJob, wallet: setWallet, owned: setOwned, toggleView, toggleSound, openCheats, locked: v => {
          setStatus(v ? "playing" : "ready");
          if (v) setShopping(false);
        } });
        setStatus("ready");
        if (import.meta.env.PROD) keepOffline().catch(console.warn); // the game plays on without it
      })
      .catch(e => {
        console.error(e);
        setStatus("failed");
      });
  });

  return (
    <main>
      <Title>Creek Harbour</Title>
      <canvas ref={canvas} class="view" />
      <div class="hud">
        <canvas ref={minimap} width="260" height="180" aria-hidden="true" />
        <p aria-live="polite">{zone()}</p>
      </div>
      <Show when={wallet() !== undefined}>
        <div class="wallet">
          <p aria-live="polite" aria-atomic="true"><WalletIcon /> <b>{wallet()}</b> Dhs</p>
          <Show when={touch() && status() === "playing" && !shopping()}>
            <button onClick={() => setStatus("ready")}>Pause</button>
          </Show>
          <button aria-expanded={shopping()} onClick={() => setShopping(v => !v)}><ShopIcon /> Shop</button>
        </div>
      </Show>
      <Show when={shopping()}>
        <section class="shop" role="dialog" aria-labelledby="shop">
          <h2 id="shop"><ShopIcon /> Marina Motors</h2>
          <ul>
            <For each={items}>{(item, i) => {
              const short = () => item.price - (wallet() ?? 0), has = () => owned().includes(item.id);
              return (
                <li>
                  <img src={game?.shopPictures[i()]} alt="" width="400" height="300" />
                  <h3>{item.name}</h3>
                  <p>{item.price} Dhs</p>
                  <button aria-label={`${has() ? "Owned" : short() > 0 ? "Locked" : "Buy"}: ${item.name}`} disabled={has() || short() > 0} onClick={() => game?.buy(i())}>
                    {has() ? "Owned" : short() > 0 ? <><LockIcon /> Locked</> : "Buy"}
                  </button>
                  <small>{has() ? hint(item.use) : short() > 0 && `Need ${short()} Dhs more`}</small>
                </li>
              );
            }}</For>
          </ul>
          <button onClick={play}>Close</button>
        </section>
      </Show>
      <p class="job">{hint(job())}</p>
      <Show when={touch() && status() === "playing" && !shopping() && prompt().includes("Press E to")} fallback={<p class="prompt" role="status">{shopping() ? "" : hint(prompt())}</p>}>
        <button class="prompt" onClick={() => tap("KeyE")}>{hint(prompt())}</button>
      </Show>
      <Show when={touch() && status() === "playing" && !shopping()}>
        <TouchControls jet={job().includes("Jet fuel")} />
      </Show>
      <Show when={status() !== "playing" && !shopping()}>
        <div class="menu">
          <h1>Creek Harbour</h1>
          <Show when={status() === "ready"} fallback={<p>{status() === "failed" ? "Could not start 3D. Check that WebGL 2 is enabled in this browser." : "Building the city…"}</p>}>
            <button class="start" onClick={play}><PlayIcon /> Play</button>
            <Show when={touch()}>
              <div class="travel">
                <For each={["Metro station", "Marina", "Central Park", "Creek Beach"]}>{(name, i) => (
                  <button onClick={() => { tap(`Digit${i() + 1}`); play(); }}>{name}</button>
                )}</For>
              </div>
              <Show when={install()}><p>For full screen: Share, then Add to Home Screen</p></Show>
            </Show>
            <div class="travel">
              <Show when={touch()}>
                <Actions owned={owned()} done={play} />
                <button onClick={openCheats}>Cheats</button>
              </Show>
              <button onClick={toggleSound}>Sound: {muted() ? "off" : "on"}</button>
            </div>
            <p class="keys">
              <Show when={!touch()} fallback={<>Stick: walk, push to the edge to run. Drag the view to look around.<br /></>}>
              <kbd>W A S D</kbd> walk <kbd>Shift</kbd> run <kbd>E</kbd> board, pick up, start a job <kbd>V</kbd> change camera <kbd>M</kbd> sound
              <br />
              <kbd>F</kbd> fly (<kbd>Space</kbd> up, <kbd>C</kbd> down) <kbd>Esc</kbd> pause, free the mouse
              <br />
              <kbd>R</kbd> scooter <kbd>J</kbd> jet booster (hold <kbd>Space</kbd>) <kbd>T</kbd> car <kbd>B</kbd> boat
              <br />
              <kbd>1</kbd> Metro station <kbd>2</kbd> Marina <kbd>3</kbd> Central Park <kbd>4</kbd> Creek Beach
              <br />
              </Show>
              Earn money: coins, litter on Creek Beach, tourist cameras,
              <br />
              promenade run (<b style={{ color: "#4fd0ff" }}>blue dot</b>), karak delivery (<b style={{ color: "#ff8a2e" }}>orange dots</b>), Creek Chicken waiter (<b style={{ color: "#ff3b3b" }}>red dot</b>)
              <br />
              Drive on the right, keep to the limit and hit nobody, or pay a fine
            </p>
          </Show>
        </div>
      </Show>
      {/* Typing must not steer the game, which listens on the window. */}
      <dialog ref={cheats} class="cheats" aria-labelledby="cheats" on:keydown={e => e.stopPropagation()}>
        <h2 id="cheats">Cheat codes</h2>
        <form onSubmit={e => {
          e.preventDefault();
          setCheated(game?.cheat(code.value) ? "Cheat activated" : "Unknown code");
          code.value = "";
        }}>
          <input ref={code} aria-label="Cheat code" autocomplete="off" spellcheck={false} required autofocus />
          <button>Enter</button>
        </form>
        <p role="status">{cheated()}</p>
        <button onClick={() => { cheats.close(); play(); }}>Close</button>
      </dialog>
      <div class="rotate">
        <p>Turn your phone sideways to play</p>
        <Show when={canTurn()}><button>Go landscape</button></Show>
      </div>
    </main>
  );
}
