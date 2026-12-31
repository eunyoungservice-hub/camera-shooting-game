import { gunshot, reloadSound } from './gunshot.js';

// 효과음은 파일 없이 만들어 낸다. 아이폰은 버튼을 누른 뒤에만 소리가 난다.
let ac, shots, reload;
export function unlock() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const load = data => { const b = ac.createBuffer(1, data.length, ac.sampleRate); b.getChannelData(0).set(data); return b; };
    shots = [0, 1, 2].map(() => load(gunshot(ac.sampleRate))); // 매번 똑같이 들리지 않게 세 가지
    reload = load(reloadSound(ac.sampleRate));
  }
  if (ac.state !== 'running') ac.resume().catch(() => {});
}
function play(buffer, vol, rate = 1) {
  if (!ac) return;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buffer; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g).connect(ac.destination);
  src.start();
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
  fire: () => play(shots?.[Math.floor(Math.random() * 3)], 0.9, 0.95 + Math.random() * 0.1),
  hit: () => { tone(700, 1400, 0.08); tone(1400, 1800, 0.1, 'square', 0.15, 0.07); },
  hurt: () => tone(220, 60, 0.28, 'sawtooth', 0.35),
  ko: () => { tone(500, 90, 0.6, 'square', 0.3); },
  reload: () => play(reload, 0.8),
  beep: () => tone(660, 660, 0.12, 'square', 0.2),
  go: () => tone(990, 990, 0.4, 'square', 0.25),
};
export const buzz = p => { try { navigator.vibrate?.(p); } catch { /* 아이폰은 진동 미지원 */ } };
