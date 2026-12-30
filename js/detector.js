// 사람 인식: 화면 가운데를 두 가지 배율로 잘라서 검사한다 (가까운 사람 / 먼 사람).
import { ObjectDetector } from '../vendor/vision_bundle.mjs';

const WASM = new URL('../vendor/vision_wasm_internal.wasm', import.meta.url).href;
const LOADER = new URL('../vendor/vision_wasm_internal.js', import.meta.url).href;
const MODEL = new URL('../vendor/person.tflite', import.meta.url).href;
const TOTAL = 13793926 + 4602795;
const SIZE = 320;
const CROPS = [1, 0.5]; // 화면 짧은 변 대비 비율

let detector, loading;
const canvas = document.createElement('canvas');
canvas.width = canvas.height = SIZE;
const ctx = canvas.getContext('2d', { willReadFrequently: true });

async function download(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const reader = res.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts, { type: url.endsWith('.wasm') ? 'application/wasm' : '' });
    parts.push(value);
    onBytes(value.length);
  }
}

export function loadDetector(onProgress) {
  loading ??= (async () => {
    let got = 0;
    const add = n => { got += n; onProgress(Math.min(99, Math.round(got / TOTAL * 100))); };
    const [wasm, model] = await Promise.all([download(WASM, add), download(MODEL, add)]);
    detector = await ObjectDetector.createFromOptions(
      { wasmLoaderPath: LOADER, wasmBinaryPath: URL.createObjectURL(wasm) },
      {
        // CPU가 폰 기종에 따른 결과 차이가 가장 적다.
        baseOptions: { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate: 'CPU' },
        runningMode: 'IMAGE', scoreThreshold: 0.4, maxResults: 5, categoryAllowlist: ['person'],
      });
    detector.detect(canvas); // 첫 실행이 느리므로 미리 한 번 돌린다
  })().catch(e => { loading = null; throw e; });
  return loading;
}

/** 조준점(프레임 중앙)이 상자 안 어디에 있는지 판정. 좌표는 0..1 */
export function judge(box) {
  const { x, y, w, h } = box, c = 0.5;
  const inset = w * 0.08;
  if (c < x + inset || c > x + w - inset || c < y || c > y + h) return null;
  const cutOff = y + h > 0.97; // 다리가 화면 밖이면 머리가 차지하는 비율이 커진다
  const headH = h * (cutOff ? 0.25 : 0.18);
  const topVisible = y > 0.02;
  const centred = c > x + w * 0.28 && c < x + w * 0.72;
  return topVisible && centred && c < y + headH ? 'head' : 'body';
}

function look(video, ratio) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const side = Math.min(vw, vh) * ratio;
  ctx.drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, SIZE, SIZE);
  let best = null;
  for (const { boundingBox: b } of detector.detect(canvas).detections) {
    const zone = judge({ x: b.originX / SIZE, y: b.originY / SIZE, w: b.width / SIZE, h: b.height / SIZE });
    if (zone === 'head') return 'head';
    best ??= zone;
  }
  return best;
}

/** 지금 카메라 화면에서 조준점에 걸린 부위: 'head' | 'body' | null */
export function aimAt(video) {
  if (!detector || !video.videoWidth) return null;
  for (const ratio of CROPS) {
    const zone = look(video, ratio);
    if (zone) return zone;
  }
  return null;
}
