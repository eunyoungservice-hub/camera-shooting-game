// 두 폰을 직접 연결한다. 끊기면 손님 쪽이 다시 건다.
const PREFIX = 'chalkak-1v1-';
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// 테스트용: ?signal=localhost:9000
const signal = new URLSearchParams(location.search).get('signal');
const options = {};
if (/^(localhost|127\.0\.0\.1):\d+$/.test(signal ?? '')) {
  const [host, port] = signal.split(':');
  Object.assign(options, { host, port: +port, path: '/', secure: false });
}

export const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), n => LETTERS[n % LETTERS.length]).join('');

/** on: { open(), close(), message(data), error(kind) } */
export function connect({ code, host, on }) {
  let peer, conn, closed = false, retry, lastSeen = 0;

  const drop = c => {
    if (c !== conn) return;
    conn = null;
    c.close();
    on.close();
    if (!host) again();
  };
  const attach = c => {
    c.on('open', () => {
      if (closed) return c.close();
      const old = conn;
      conn = c;
      if (old && old !== c) old.close();
      lastSeen = Date.now();
      on.open();
    });
    c.on('data', d => {
      if (c !== conn || typeof d !== 'object' || !d) return;
      lastSeen = Date.now();
      if (d.t !== 'beat') on.message(d);
    });
    c.on('close', () => drop(c));
    c.on('error', () => drop(c));
  };
  const dial = () => {
    if (closed || conn) return;
    if (peer.destroyed) return begin();
    if (peer.disconnected) peer.reconnect();
    else if (peer.open) attach(peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }));
  };
  const again = () => { clearTimeout(retry); if (!closed) retry = setTimeout(() => { dial(); again(); }, 4000); };

  function begin() {
    peer = host ? new Peer(PREFIX + code, options) : new Peer(options);
    peer.on('open', () => { if (!host) { dial(); again(); } else on.listening?.(); });
    peer.on('connection', c => {
      if (!host) return c.close();
      // 이미 살아 있는 상대가 있으면 세 번째 사람은 거절한다. 같은 상대의 재접속은 허용.
      if (conn && conn.peer !== c.peer && Date.now() - lastSeen < 4000) {
        c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); });
        return;
      }
      attach(c);
    });
    peer.on('disconnected', () => { if (!closed) setTimeout(() => !closed && !peer.destroyed && peer.disconnected && peer.reconnect(), 1500); });
    peer.on('error', e => {
      on.error(e.type);
      if (peer.destroyed && !closed) setTimeout(() => !closed && begin(), 3000);
    });
  }
  begin();

  const beat = setInterval(() => {
    if (!conn) return;
    if (Date.now() - lastSeen > 6000) return drop(conn);
    if (conn.open) conn.send({ t: 'beat' });
  }, 1000);

  return {
    send(d) { if (conn?.open) conn.send(d); },
    close() {
      closed = true;
      clearInterval(beat); clearTimeout(retry);
      const p = peer;
      setTimeout(() => p.destroy(), 300); // 마지막 메시지가 나갈 시간
    },
  };
}
