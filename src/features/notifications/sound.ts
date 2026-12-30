// Zvuk novog obaveštenja: kratak dvotonski signal iz Web Audio API (bez zvučnog fajla).
// Pregledač dozvoljava zvuk tek posle prvog klika na stranici — do tada se signal preskače.
const STORAGE_KEY = "medikalija.notificationSound";

type AudioCtor = typeof AudioContext;
let ctx: AudioContext | null = null;

const audioContext = (): AudioContext | null => {
  if (ctx) return ctx;
  const Ctor: AudioCtor | undefined = typeof window === "undefined" ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext);
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    ctx = null;
  }
  return ctx;
};

/** Prvi klik ili taster "otključava" zvuk (pravilo pregledača) */
export function unlockNotificationSound() {
  if (typeof window === "undefined") return;
  const unlock = () => {
    const c = audioContext();
    if (c && c.state === "suspended") void c.resume().catch(() => {});
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

export const isNotificationSoundOn = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
};

export const setNotificationSoundOn = (on: boolean) => {
  try {
    localStorage.setItem(STORAGE_KEY, on ? "on" : "off");
  } catch {
    /* privatni režim: podešavanje se ne pamti */
  }
};

/** Dva kratka tona (kao "ding-dong"), tiho i prijatno */
export function playNotificationSound() {
  if (!isNotificationSoundOn()) return;
  const c = audioContext();
  if (!c || c.state !== "running") return;
  const now = c.currentTime;
  [
    { freq: 880, at: 0 },
    { freq: 1318.5, at: 0.12 },
  ].forEach(({ freq, at }) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + at);
    gain.gain.exponentialRampToValueAtTime(0.18, now + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.45);
    osc.connect(gain).connect(c.destination);
    osc.start(now + at);
    osc.stop(now + at + 0.5);
  });
}
