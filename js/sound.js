// 효과음은 파일 없이 만들어 낸다. 아이폰은 버튼을 누른 뒤에만 소리가 난다.
let ac;
export function unlock() {
  ac ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
function tone(from, to, dur, type = 'square', vol = 0.18, delay = 0) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t); o.stop(t + dur);
}
export const sfx = {
  fire: () => tone(1100, 160, 0.13, 'sawtooth'),
  hit: () => { tone(700, 1400, 0.08); tone(1400, 1800, 0.1, 'square', 0.15, 0.07); },
  hurt: () => tone(220, 60, 0.28, 'sawtooth', 0.35),
  ko: () => { tone(500, 90, 0.6, 'square', 0.3); },
  reload: () => { tone(300, 420, 0.06); tone(420, 640, 0.07, 'square', 0.18, 0.12); },
  beep: () => tone(660, 660, 0.12, 'square', 0.2),
  go: () => tone(990, 990, 0.4, 'square', 0.25),
};
export const buzz = p => { try { navigator.vibrate?.(p); } catch { /* 아이폰은 진동 미지원 */ } };
