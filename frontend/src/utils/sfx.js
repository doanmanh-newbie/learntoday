// Âm thanh phản hồi khi trả lời (tạo bằng Web Audio, không cần file). Tắt/bật lưu trong localStorage.
// Kèm rung nhẹ khi sai trên điện thoại hỗ trợ.
const KEY = 'lt_sfx_muted';
let ctx = null;
const listeners = new Set();

export function isMuted() {
  try { return globalThis.localStorage?.getItem(KEY) === '1'; } catch { return false; }
}

export function setMuted(muted) {
  try { globalThis.localStorage?.setItem(KEY, muted ? '1' : '0'); } catch { /* bỏ qua */ }
  listeners.forEach((fn) => fn(muted));
}

export function onMutedChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function audio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, start, dur, type = 'sine', gain = 0.08) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Đúng: hai nốt đi lên. Chuỗi đúng dài thì nốt cao hơn một chút. */
export function playCorrect(streak = 1) {
  if (isMuted()) return;
  try {
    const lift = Math.min(streak - 1, 4) * 40;
    tone(660 + lift, 0, 0.12);
    tone(880 + lift, 0.09, 0.18);
  } catch { /* trình duyệt chặn âm thanh: bỏ qua */ }
}

/** Sai: một nốt trầm ngắn + rung nhẹ. */
export function playWrong() {
  try { globalThis.navigator?.vibrate?.(60); } catch { /* bỏ qua */ }
  if (isMuted()) return;
  try { tone(196, 0, 0.22, 'triangle', 0.09); } catch { /* bỏ qua */ }
}
