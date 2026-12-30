import { loadDetector, aimAt } from './detector.js';
import { connect, newCode } from './net.js';
import { Body, Gun, MAX_HP, MAG, DAMAGE, emptyTally, cleanTally, score } from './match.js';
import { saveMatch, sortedRank } from './rank.js';
import { unlock, sfx, buzz } from './sound.js';

const $ = id => document.getElementById(id);
const COUNTDOWN = 4000, PRACTICE_SEC = 60;
const S = { mode: null, me: '', foe: '', net: null, linked: false, cam: false, model: false, foeReady: false, g: null, foeAgain: false };
let stream, wake;

const show = id => { for (const s of document.querySelectorAll('body>section')) s.hidden = s.id !== id; scrollTo(0, 0); };
const cleanName = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 10) || '친구';

/* ---------- 처음 화면 ---------- */
$('name').value = (() => { try { return localStorage.getItem('chalkak-name') ?? ''; } catch { return ''; } })();
const invited = () => (location.hash.slice(1).toUpperCase().match(/^[A-Z2-9]{5}$/) ?? [''])[0];
function applyInvite() {
  const code = invited();
  $('code').value = code;
  $('join').classList.toggle('main', !!code);
  $('create').classList.toggle('main', !code);
  if (code) $('enter').insertBefore($('codeRow'), $('create'));
}
applyInvite();
addEventListener('hashchange', () => { if (!S.mode) applyInvite(); });

// 카카오톡 안에서 열면 카메라가 막힐 수 있어서 기본 브라우저로 넘긴다
if (/KAKAOTALK/i.test(navigator.userAgent)) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);

function enter(mode, code) {
  if (!$('name').reportValidity()) return;
  if (mode === 'guest' && !/^[A-Z2-9]{5}$/.test(code)) { $('homeMsg').textContent = '방 코드 5자리를 입력해 주세요.'; return; }
  $('homeMsg').textContent = '';
  S.me = cleanName($('name').value);
  try { localStorage.setItem('chalkak-name', S.me); } catch { /* 무시 */ }
  Object.assign(S, { mode, code, foe: mode === 'practice' ? '연습' : '친구', linked: false, foeReady: false, foeAgain: false });
  unlock();
  openLobby();
  startCamera();
  loadModel();
  if (mode !== 'practice') openNet();
}
$('enter').addEventListener('submit', e => { e.preventDefault(); invited() ? enter('guest', invited()) : enter('host', newCode()); });
$('create').addEventListener('click', e => { if (invited()) { e.preventDefault(); enter('host', newCode()); } });
$('join').addEventListener('click', () => enter('guest', $('code').value.trim().toUpperCase()));
$('practice').addEventListener('click', () => enter('practice'));

/* ---------- 대기실 ---------- */
function openLobby() {
  const host = S.mode === 'host', solo = S.mode === 'practice';
  show('lobby');
  $('lobbyTitle').textContent = host ? '친구를 부르세요' : solo ? '혼자 연습' : `방 ${S.code}`;
  $('invite').hidden = !host;
  $('durations').hidden = !host;
  $('rPeer').hidden = solo;
  $('start').hidden = S.mode === 'guest';
  $('lobbyMsg').textContent = solo ? '아무나 조준해 보세요. 1분 동안 명중 수를 세요.' : '';
  if (host) {
    const url = location.href.split('#')[0] + '#' + S.code;
    $('roomCode').textContent = S.code;
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    $('share').onclick = async () => {
      try {
        if (navigator.share) await navigator.share({ title: '찰칵 배틀', text: `${S.me}님이 대결을 신청했어요. 방 코드 ${S.code}`, url });
        else { await navigator.clipboard.writeText(url); $('lobbyMsg').textContent = '링크를 복사했어요.'; }
      } catch (e) { if (e.name !== 'AbortError') $('lobbyMsg').textContent = url; }
    };
  }
  refresh();
}
function row(id, ok, text) { $(id).classList.toggle('ok', ok); $(id).querySelector('b').textContent = text; }
function refresh() {
  if (S.cam) row('rCam', true, '준비됨');
  if (S.model) row('rModel', true, '준비됨');
  if (S.mode !== 'practice') row('rPeer', S.linked && S.foeReady, !S.linked ? '기다리는 중' : S.foeReady ? `${S.foe} 준비됨` : `${S.foe} 준비 중`);
  const mine = S.cam && S.model;
  $('start').disabled = !(mine && (S.mode === 'practice' || (S.linked && S.foeReady)));
  if (S.mode === 'guest' && mine && S.linked) $('lobbyMsg').textContent = `${S.foe}님이 시작하면 바로 시작돼요.`;
}
const sendHello = () => S.net?.send({ t: 'hello', name: S.me, ready: S.cam && S.model });

async function startCamera() {
  if (stream?.active) { S.cam = true; refresh(); return; }
  S.cam = false; row('rCam', false, '허용해 주세요');
  try {
    if (!navigator.mediaDevices) throw new DOMException('', 'NotSupportedError');
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (!S.mode) return stopCamera();
    $('cam').srcObject = stream;
    await $('cam').play().catch(() => {});
    stream.getVideoTracks()[0].addEventListener('ended', () => { S.cam = false; if (S.mode) startCamera(); });
    S.cam = true;
    refresh(); sendHello();
  } catch (e) {
    row('rCam', false, '사용 불가');
    $('lobbyMsg').textContent = e.name === 'NotAllowedError'
      ? '카메라가 막혀 있어요. 브라우저 설정에서 이 사이트의 카메라를 허용하고 새로고침해 주세요.'
      : '카메라를 열 수 없어요. 아이폰은 Safari, 안드로이드는 Chrome에서 열어 주세요.';
  }
}
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; S.cam = false; $('cam').srcObject = null; }

async function loadModel() {
  if (S.model) return;
  try {
    await loadDetector(p => row('rModel', false, `${p}%`));
    S.model = true;
    refresh(); sendHello();
  } catch (e) {
    console.error(e);
    row('rModel', false, '실패');
    $('lobbyMsg').textContent = '사람 인식 파일을 받지 못했어요. 인터넷을 확인하고 새로고침해 주세요.';
  }
}

/* ---------- 연결 ---------- */
function openNet() {
  S.net = connect({
    code: S.code, host: S.mode === 'host',
    on: {
      open() {
        S.linked = true; sendHello(); refresh();
        const g = S.g;
        if (g) { for (const h of g.pending.values()) S.net.send(h); sendState(g); if (g.over) sendFinal(g); }
      },
      close() { S.linked = false; S.foeReady = false; refresh(); },
      message: onMessage,
      error(kind) {
        if (S.g) return;
        const m = {
          'peer-unavailable': '아직 방을 찾지 못했어요. 코드가 맞는지 확인해 주세요. 계속 찾고 있어요.',
          'network': '연결 서버에 닿지 않아요. 다시 시도하고 있어요.',
          'server-error': '연결 서버에 닿지 않아요. 다시 시도하고 있어요.',
          'unavailable-id': '방 코드가 겹쳤어요. 나갔다가 방을 다시 만들어 주세요.',
          'browser-incompatible': '이 브라우저는 지원하지 않아요. Safari나 Chrome에서 열어 주세요.',
        }[kind];
        if (m) $('lobbyMsg').textContent = m;
      },
    },
  });
}
function onMessage(m) {
  const g = S.g;
  switch (m.t) {
    case 'hello':
      S.foe = cleanName(m.name); S.foeReady = m.ready === true;
      if (S.mode === 'guest' && !g) $('lobbyMsg').textContent = '';
      $('foeName').textContent = S.foe;
      refresh();
      break;
    case 'full': leave(); $('homeMsg').textContent = '이미 두 명이 게임 중인 방이에요.'; break;
    case 'start':
      if (S.mode === 'guest' && [180, 240, 300].includes(m.sec)) startGame(m.sec, String(m.id));
      break;
    case 'hit': {
      if (!g || m.game !== g.id) return;
      if (!g.over && g.started) {
        const r = g.body.take(String(m.id), m.zone, performance.now());
        if (r) onHurt(g, r);
      }
      S.net.send({ t: 'ack', game: g.id, id: m.id, tally: g.body.t });
      break;
    }
    case 'ack':
      if (!g || m.game !== g.id || !g.pending.delete(String(m.id))) return;
      onAck(g, cleanTally(m.tally));
      break;
    case 'state': if (g && m.game === g.id && !g.foeFinal) { g.dealt = cleanTally(m.tally); draw(g); } break;
    case 'final':
      if (!g || m.game !== g.id) return;
      g.foeFinal = true; g.dealt = cleanTally(m.tally); g.foeShots = Math.max(0, Math.trunc(m.shots) || 0);
      if (g.over) finish(g);
      break;
    case 'again': S.foeAgain = true; rematch(); break;
    case 'bye':
      S.foeReady = false;
      if (g && !g.done) { g.left = true; endGame(g); }
      break;
  }
}
const sendState = g => S.net?.send({ t: 'state', game: g.id, tally: g.body.t });
const sendFinal = g => S.net?.send({ t: 'final', game: g.id, tally: g.body.t, shots: g.gun.shots });

/* ---------- 게임 ---------- */
$('start').addEventListener('click', () => {
  unlock();
  if (S.mode === 'practice') return startGame(PRACTICE_SEC, 'solo');
  hostStart();
});
function hostStart() {
  const sec = +document.querySelector('[name=dur]:checked').value, id = newCode();
  S.net.send({ t: 'start', sec, id });
  startGame(sec, id);
}

function startGame(sec, id) {
  clearInterval(S.g?.timer);
  const now = performance.now();
  const g = S.g = {
    id, sec, t0: now + COUNTDOWN, end: now + COUNTDOWN + sec * 1000, started: false, over: false, done: false,
    body: new Body(), gun: new Gun(), dealt: emptyTally(), pending: new Map(), seq: 0, count: 0, foeFinal: false, foeShots: 0, zoom: 1, lock: null,
  };
  S.foeAgain = S.meAgain = false;
  $('meName').textContent = S.me; $('foeName').textContent = S.foe;
  $('pop').textContent = ''; $('clock').className = ''; setZoom(g, 1);
  show('game'); $('cam').play().catch(() => {});
  keepAwake();
  g.timer = setInterval(() => tick(g), 100);
  tick(g); aimLoop(g);
}

function banner(big, small) {
  const b = $('banner');
  b.hidden = !big;
  if (!big) return;
  b.textContent = big;
  if (small) { const s = document.createElement('small'); s.textContent = small; b.append(s); }
}

function tick(g) {
  if (S.g !== g || g.over) return;
  const now = performance.now();
  if (now < g.t0) {
    const n = Math.min(3, Math.ceil((g.t0 - now) / 1000));
    if (n !== g.count) { g.count = n; sfx.beep(); }
    banner(String(n), '서로 떨어지세요');
  } else {
    if (!g.started) { g.started = true; sfx.go(); buzz(200); }
    if (now >= g.end) return endGame(g);
    if (g.body.tick(now)) { sfx.go(); sendState(g); }
    if (g.gun.tick(now)) sfx.reload();
    if (g.body.isDown(now)) banner('쓰러짐', `${Math.ceil((g.body.downUntil - now) / 1000)}초 뒤 부활`);
    else if (S.mode !== 'practice' && !S.linked) banner('연결 끊김', '다시 연결하고 있어요');
    else if (now < g.t0 + 700) banner('시작');
    else banner('');
  }
  draw(g);
}

function draw(g) {
  const left = Math.max(0, Math.min(g.sec, Math.ceil((g.end - performance.now()) / 1000)));
  $('clock').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  $('clock').classList.toggle('low', left <= 10);
  $('meHp').style.width = g.body.t.hp + '%'; $('foeHp').style.width = g.dealt.hp / MAX_HP * 100 + '%';
  $('meScore').textContent = score(g.dealt); $('foeScore').textContent = score(g.body.t);
  $('ammo').textContent = g.gun.reloadEnd ? '…' : g.gun.ammo;
  $('fire').classList.toggle('off', !!g.gun.reloadEnd || g.body.isDown(performance.now()));
}

// 조준점 색을 바꾸기 위한 반복 인식. 폰이 느리면 알아서 쉬어 간다.
function aimLoop(g) {
  if (S.g !== g || g.over) return;
  const t = performance.now();
  if (!document.hidden) { try { setLock(g, aimAt($('cam'))); } catch (e) { console.error(e); } }
  setTimeout(() => aimLoop(g), Math.max(60, performance.now() - t));
}
function setLock(g, zone) { g.lock = zone; $('aim').classList.toggle('lock', !!zone); }

function fire() {
  const g = S.g;
  if (!g || !g.started || g.over || g.body.isDown(performance.now())) return;
  if (!g.gun.fire(performance.now())) return draw(g);
  sfx.fire(); buzz(25);
  $('aim').classList.add('kick'); setTimeout(() => $('aim').classList.remove('kick'), 90);
  draw(g);
  const zone = aimAt($('cam')); // 누른 순간의 화면으로 판정
  setLock(g, zone);
  if (!zone) return;
  if (S.mode === 'practice') return practiceHit(g, zone);
  const h = { t: 'hit', game: g.id, id: `${S.mode}-${++g.seq}`, zone };
  g.pending.set(h.id, h);
  S.net.send(h);
}
let dummy;
function practiceHit(g, zone) {
  if (!g.seq) dummy = new Body();
  dummy.take(String(++g.seq), zone, performance.now());
  onAck(g, { ...dummy.t });
}
let popTimer;
function pop(text) { $('pop').textContent = text; clearTimeout(popTimer); popTimer = setTimeout(() => { $('pop').textContent = ''; }, 700); }
function onAck(g, t) {
  const d = g.dealt;
  if (t.kos > d.kos) { pop('쓰러뜨렸다!'); sfx.ko(); buzz([40, 40, 80]); }
  else if (t.heads > d.heads) { pop(`헤드샷 +${DAMAGE.head}`); sfx.hit(); buzz(50); }
  else if (t.hits > d.hits) { pop(`명중 +${DAMAGE.body}`); sfx.hit(); buzz(40); }
  else pop('쓰러져 있어요');
  g.dealt = t; draw(g);
}
function onHurt(g, r) {
  $('hurt').classList.remove('on'); void $('hurt').offsetWidth; $('hurt').classList.add('on');
  if (r === 'ko') { sfx.ko(); buzz([300, 100, 300]); } else { sfx.hurt(); buzz(180); }
  draw(g);
}
function setZoom(g, z) { g.zoom = z; $('cam').style.transform = `scale(${z})`; $('zoom').querySelector('b').textContent = z + 'x'; }

$('fire').addEventListener('pointerdown', e => { e.preventDefault(); unlock(); fire(); });
$('fire').addEventListener('click', e => { if (e.detail === 0) fire(); }); // 키보드
$('reload').addEventListener('click', () => { const g = S.g; if (g && g.gun.reload(performance.now())) { sfx.reload(); draw(g); } });
$('zoom').addEventListener('click', () => { if (S.g) setZoom(S.g, S.g.zoom === 1 ? 2 : 1); });
$('quit').addEventListener('click', () => {
  const b = $('quit');
  if (b.dataset.sure) { clearTimeout(+b.dataset.sure); quitReset(); return leave(); }
  b.textContent = '한 번 더 누르면 나가요';
  b.dataset.sure = setTimeout(quitReset, 2500);
});
function quitReset() { delete $('quit').dataset.sure; $('quit').textContent = '그만하기'; }

/* ---------- 결과 ---------- */
function endGame(g) {
  if (g.over) return;
  g.over = true; clearInterval(g.timer); draw(g);
  sfx.go(); buzz(400); banner('끝', S.mode === 'practice' || g.left ? '' : '점수 집계 중');
  if (S.mode === 'practice' || g.left) return setTimeout(() => finish(g), 900);
  sendFinal(g);
  if (g.foeFinal) finish(g);
  setTimeout(() => finish(g), 8000); // 상대 응답이 없으면 마지막으로 받은 기록으로
}
function finish(g) {
  if (g.done || S.g !== g) return;
  g.done = true; wake?.release().catch(() => {}); banner('');
  const solo = S.mode === 'practice', mine = g.dealt, theirs = g.body.t;
  const a = score(mine), b = score(theirs);
  const outcome = g.left || a > b ? 'win' : a < b ? 'lose' : 'draw';
  $('verdict').textContent = solo ? `${mine.hits}발 명중` : { win: '승리', lose: '패배', draw: '무승부' }[outcome];
  $('resultSub').textContent = solo ? '' : g.left ? '상대가 게임에서 나갔어요.' : !g.foeFinal ? '상대와 연결이 끊겨 마지막 기록으로 계산했어요.' : '';
  $('colMe').textContent = S.me; $('colFoe').textContent = solo ? '' : S.foe;
  const pct = (h, s) => s ? Math.round(h / s * 100) + '%' : '-';
  const rows = [
    ['점수', a, b], ['맞힌 수', mine.hits, theirs.hits], ['헤드샷', mine.heads, theirs.heads],
    ['쓰러뜨린 수', mine.kos, theirs.kos], ['명중률', pct(mine.hits, g.gun.shots), g.foeFinal ? pct(theirs.hits, g.foeShots) : '-'],
  ];
  $('stats').tBodies[0].replaceChildren(...rows.map(r => tr(solo ? [r[0], r[1], ''] : r)));
  $('again').textContent = '한 판 더'; $('again').disabled = !!g.left;
  if (!solo) saveMatch([
    { name: S.me, outcome, hits: mine.hits },
    { name: S.foe === S.me ? S.foe + ' (상대)' : S.foe, outcome: { win: 'lose', lose: 'win', draw: 'draw' }[outcome], hits: theirs.hits },
  ]);
  show('result');
  rematch();
}
function tr(cells) { const r = document.createElement('tr'); for (const c of cells) { const d = document.createElement('td'); d.textContent = c; r.append(d); } return r; }

$('again').addEventListener('click', () => {
  unlock();
  if (S.mode === 'practice') return startGame(PRACTICE_SEC, 'solo');
  S.meAgain = true; S.net.send({ t: 'again' });
  $('again').disabled = true; $('again').textContent = '상대를 기다리는 중';
  rematch();
});
function rematch() {
  if (!S.g?.done) return;
  if (S.foeAgain && !S.meAgain) $('resultSub').textContent = `${S.foe}님이 한 판 더 하자고 해요.`;
  if (S.mode === 'host' && S.foeAgain && S.meAgain) hostStart();
}
$('toHome').addEventListener('click', leave);

function leave() {
  S.net?.send({ t: 'bye' }); S.net?.close(); S.net = null;
  clearInterval(S.g?.timer); S.g = null; S.mode = null; S.linked = S.foeReady = false;
  stopCamera(); wake?.release().catch(() => {}); banner('');
  row('rPeer', false, '기다리는 중');
  show('home');
}
$('leave').addEventListener('click', leave);

/* ---------- 랭킹 ---------- */
let rankFrom = 'home';
function openRank(from) {
  rankFrom = from;
  const list = sortedRank();
  $('rankTable').hidden = !list.length; $('rankEmpty').hidden = !!list.length;
  $('rankTable').tBodies[0].replaceChildren(...list.map((r, i) => tr([i + 1, r.name, r.win, r.lose, r.hits])));
  show('rank');
}
$('openRank').addEventListener('click', () => openRank('home'));
$('toRank').addEventListener('click', () => openRank('result'));
$('rankBack').addEventListener('click', () => show(rankFrom));

/* ---------- 화면 꺼짐 방지 ---------- */
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* 미지원 */ } }
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !S.g || S.g.over) return;
  keepAwake(); $('cam').play().catch(() => {});
});
