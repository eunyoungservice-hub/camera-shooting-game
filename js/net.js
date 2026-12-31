// 두 폰을 공개 MQTT 서버 두 곳으로 동시에 잇는다.
// 폰끼리 직접 연결하지 않으므로 와이파이와 LTE처럼 네트워크가 달라도 된다.
// 내용은 방 코드로 만든 키로 암호화하고, 같은 메시지는 먼저 온 것만 쓴다.
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const STALE_MS = 6000;

// 테스트용: ?broker=ws://127.0.0.1:9001
const local = new URLSearchParams(location.search).get('broker');
const urls = /^ws:\/\/(localhost|127\.0\.0\.1):\d+$/.test(local ?? '') ? [local] : BROKERS;

export const newCode = (n = 5) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), v => LETTERS[v % LETTERS.length]).join('');

// 새로고침해도 같은 사람으로 알아보기 위한 번호
const sid = (() => {
  try { return sessionStorage.chalkakSid ??= newCode(12); } catch { return newCode(12); }
})();

const bytes = s => new TextEncoder().encode(s);
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes(s)));

/** on: { open(), close(), message(data), server(ok) } */
export function connect({ code, host, on }) {
  const epoch = newCode(8), seen = new Set();
  let clients = [], key, base, seq = 0, foe = null, foeEpoch, lastSnap = 0, lastSeen = 0, linked = false, closed = false, serverOk = false;
  let queue = Promise.resolve();

  const checkServer = () => {
    const ok = clients.some(c => c.connected);
    if (ok !== serverOk) { serverOk = ok; on.server(ok); }
  };

  function dial() {
    for (const c of clients) c.end(true);
    clients = urls.map(url => {
      const c = mqtt.connect(url, { clientId: 'chalkak_' + newCode(14), clean: true, keepalive: 10, connectTimeout: 6000, reconnectPeriod: 1500, queueQoSZero: false });
      c.on('connect', () => { c.subscribe(`${base}/${host ? 'g' : 'h'}`); checkServer(); });
      c.on('close', checkServer);
      c.on('error', () => {});
      c.on('message', (_, data) => receive(data));
      return c;
    });
  }

  async function receive(data) {
    let m;
    try {
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
      m = JSON.parse(new TextDecoder().decode(plain));
    } catch { return; } // 다른 방이거나 깨진 메시지
    if (closed || typeof m?.d !== 'object' || !m.d || (m.to && m.to !== sid)) return;
    const uid = `${m.e}:${m.n}`;
    if (seen.has(uid)) return;
    seen.add(uid);
    const now = Date.now();
    if (m.s !== foe) {
      // 방에는 두 명만. 자리가 비었을 때만 새 사람을 받는다.
      if (foe && now - lastSeen < STALE_MS) { if (host) send({ t: 'full' }, m.s); return; }
      if (m.d.t === 'full') return on.message(m.d);
      if (m.d.t === 'bye') return;
      foe = m.s;
    }
    if (m.e !== foeEpoch) { foeEpoch = m.e; lastSnap = 0; }
    if (m.d.t === 'snap') { if (m.n < lastSnap) return; lastSnap = m.n; }
    lastSeen = now;
    if (m.d.t === 'bye') { foe = null; linked = false; on.message(m.d); return on.close(); }
    if (!linked) { linked = true; on.open(); }
    on.message(m.d);
  }

  function send(d, to) {
    const body = bytes(JSON.stringify({ s: sid, e: epoch, n: ++seq, to, d }));
    queue = queue.then(async () => {
      if (!key) return;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, body));
      const out = new Uint8Array(12 + ct.length);
      out.set(iv); out.set(ct, 12);
      for (const c of clients) if (c.connected) c.publish(`${base}/${host ? 'h' : 'g'}`, out);
    }).catch(e => console.error(e));
  }

  (async () => {
    key = await crypto.subtle.importKey('raw', await sha('chalkak-key:' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
    base = 'chalkak1v1/' + Array.from((await sha('chalkak-room:' + code)).slice(0, 10), b => b.toString(16).padStart(2, '0')).join('');
    if (!closed) dial();
  })();

  const watch = setInterval(() => {
    if (linked && Date.now() - lastSeen > STALE_MS) { linked = false; on.close(); }
  }, 500);

  // 다른 앱에 다녀오면 폰이 소켓을 조용히 죽여 둔다. 돌아오는 즉시 새로 연결한다.
  let hiddenAt = 0;
  const onVisible = () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (key && Date.now() - hiddenAt > 2000) dial();
  };
  document.addEventListener('visibilitychange', onVisible);

  return {
    send,
    close() {
      send({ t: 'bye' });
      closed = true;
      clearInterval(watch);
      document.removeEventListener('visibilitychange', onVisible);
      setTimeout(() => { for (const c of clients) c.end(true); }, 500); // 마지막 메시지가 나갈 시간
    },
  };
}
