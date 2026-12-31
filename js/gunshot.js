// 총성과 장전음을 숫자로 직접 만든다 (녹음 파일이 없어 저작권 걱정이 없다).
const TAU = Math.PI * 2;
const lowpass = (sr) => { let y = 0; return (x, hz) => (y += (1 - Math.exp(-TAU * hz / sr)) * (x - y)); };
const noise = () => Math.random() * 2 - 1;

function normalise(a, peak) {
  let max = 0;
  for (const v of a) max = Math.max(max, Math.abs(v));
  return a.map(v => v / max * peak);
}
/** 쇠가 부딪히는 짧은 소리 */
function clack(out, sr, at, vol, tones) {
  const from = Math.floor(at * sr), n = Math.floor(0.06 * sr);
  for (let i = 0; i < n && from + i < out.length; i++) {
    const t = i / sr;
    let v = noise() * Math.exp(-t / 0.003);
    for (const hz of tones) v += Math.sin(TAU * hz * t) * Math.exp(-t / 0.011) * 0.5;
    out[from + i] += v * vol;
  }
}

export function gunshot(sr) {
  const n = Math.floor(sr * 1.1), dry = new Float32Array(n), out = new Float32Array(n);
  const a = lowpass(sr), b = lowpass(sr), c = lowpass(sr);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const crack = noise() * Math.exp(-t / 0.004) * 2.2;                                  // "탕" 첫 파열
    const body = b(a(noise(), 700 + 5000 * Math.exp(-t / 0.03)), 6000) * Math.exp(-t / 0.045) * 2.6; // 화약 폭발
    phase += TAU * (55 + 190 * Math.exp(-t / 0.03)) / sr;
    const thump = Math.sin(phase) * Math.exp(-t / 0.06) * 0.9;                           // 묵직한 저음
    const tail = c(noise(), 900) * Math.exp(-t / 0.26) * 0.9 * Math.min(1, t / 0.02);    // 길게 남는 울림
    dry[i] = crack * 0.8 + Math.tanh((crack + body + thump) * 1.5) + tail;
  }
  // 벽에 부딪혀 돌아오는 소리
  const echoes = [[0.043, 0.3], [0.079, 0.22], [0.127, 0.16], [0.191, 0.11], [0.283, 0.07]].map(([s, g]) => [Math.floor(s * sr), g, lowpass(sr)]);
  for (let i = 0; i < n; i++) {
    let v = dry[i];
    for (const [d, g, lp] of echoes) if (i >= d) v += lp(dry[i - d], 1600) * g;
    out[i] = v * Math.min(1, (n - i) / (0.1 * sr));
  }
  clack(out, sr, 0.085, 0.1, [2300, 3700]); // 슬라이드
  return normalise(normalise(out, 2.6).map(Math.tanh), 0.95); // 폰 스피커에서도 크게 들리게 눌러 준다
}

export function reloadSound(sr) {
  const out = new Float32Array(Math.floor(sr * 0.75));
  clack(out, sr, 0.0, 0.5, [900, 1700]);          // 탄창 빼기
  clack(out, sr, 0.3, 0.8, [600, 1300, 2100]);    // 탄창 끼우기
  clack(out, sr, 0.52, 0.7, [1900, 3100]);        // 슬라이드 당기기
  clack(out, sr, 0.61, 1.0, [1500, 2600, 4100]);  // 슬라이드 놓기
  return normalise(out, 0.6);
}
