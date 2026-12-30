const toggle = document.querySelector("#effects");
const setting = "crazywords.effects";
let muted = false,
  context,
  gain,
  loading;
const buffers = new Map();
try {
  muted = localStorage.getItem(setting) === "off";
} catch {
  /* Private browsing can disable storage. */
}

function showSetting() {
  toggle.setAttribute("aria-pressed", String(!muted));
  toggle.title = muted ? "Spieltöne einschalten" : "Spieltöne stummschalten";
  if (gain) gain.gain.value = muted ? 0 : 0.55;
}

// Browsers allow a new audio context to play after a user gesture.
// Voice recordings use separate controls and never go through this gain.
function unlock() {
  if (muted || !window.AudioContext) return;
  try {
    if (!context) {
      context = new AudioContext();
      gain = context.createGain();
      gain.connect(context.destination);
      showSetting();
    }
    if (context.state !== "running") context.resume().catch(() => {});
    loading ??= Promise.allSettled(
      ["pop", "spark", "win"].map(async (key) => {
        const response = await fetch("/fx/" + key + ".wav");
        if (response.ok)
          buffers.set(
            key,
            await context.decodeAudioData(await response.arrayBuffer()),
          );
      }),
    );
  } catch {
    /* The game also works without sound output. */
  }
}

showSetting();
document.addEventListener("pointerup", unlock);
document.addEventListener("keydown", unlock);
toggle.onclick = () => {
  muted = !muted;
  showSetting();
  try {
    localStorage.setItem(setting, muted ? "off" : "on");
  } catch {}
  if (!muted) unlock();
};

export function playReveal(before, after) {
  if (
    !before ||
    muted ||
    after.auto ||
    document.hidden ||
    context?.state !== "running"
  )
    return;
  let key;
  if (after.phase === "reveal") {
    if (after.solution !== undefined && before.solution === undefined)
      key = "spark";
    else if (after.guesses.length && after.step !== before.step) key = "pop";
  } else if (after.phase === "end" && before.phase !== "end") key = "win";
  if (!buffers.has(key)) return;
  const source = context.createBufferSource();
  source.buffer = buffers.get(key);
  source.connect(gain);
  source.start();
}
