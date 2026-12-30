// 게임 규칙. 화면이나 네트워크를 모르는 순수 로직.
// 맞은 쪽 폰이 자기 체력과 "맞은 기록"의 기준이라서 두 폰의 결과가 항상 같다.
export const DAMAGE = { body: 10, head: 25 };
export const MAX_HP = 100, MAG = 12;
export const RELOAD_MS = 1500, FIRE_MS = 280, DOWN_MS = 5000, KO_BONUS = 50;

export const emptyTally = () => ({ hits: 0, heads: 0, damage: 0, kos: 0, hp: MAX_HP });
export const score = t => t.damage + t.kos * KO_BONUS;

/** 내가 맞은 기록 */
export class Body {
  constructor() { this.t = emptyTally(); this.seen = new Set(); this.downUntil = 0; }
  isDown(now) { return now < this.downUntil; }
  tick(now) {
    if (this.t.hp === 0 && !this.isDown(now)) { this.t.hp = MAX_HP; return true; }
    return false;
  }
  /** 반환: 'hit' | 'ko' | null (중복이거나 쓰러져 있는 중) */
  take(id, zone, now) {
    if (this.seen.has(id) || !Object.hasOwn(DAMAGE, zone)) return null;
    this.seen.add(id);
    this.tick(now);
    if (this.isDown(now)) return null;
    const dmg = Math.min(DAMAGE[zone], this.t.hp);
    this.t.hits++;
    if (zone === 'head') this.t.heads++;
    this.t.damage += dmg;
    this.t.hp -= dmg;
    if (this.t.hp > 0) return 'hit';
    this.t.kos++;
    this.downUntil = now + DOWN_MS;
    return 'ko';
  }
}

export class Gun {
  constructor() { this.ammo = MAG; this.shots = 0; this.last = -Infinity; this.reloadEnd = 0; }
  tick(now) { if (this.reloadEnd && now >= this.reloadEnd) { this.ammo = MAG; this.reloadEnd = 0; return true; } return false; }
  reload(now) { if (this.reloadEnd || this.ammo === MAG) return false; this.reloadEnd = now + RELOAD_MS; return true; }
  fire(now) {
    this.tick(now);
    if (this.reloadEnd || now - this.last < FIRE_MS) return false;
    if (this.ammo === 0) { this.reload(now); return false; }
    this.ammo--; this.shots++; this.last = now;
    if (this.ammo === 0) this.reload(now);
    return true;
  }
}

/** 상대가 보낸 기록을 안전한 숫자로 */
export function cleanTally(x) {
  const n = (v, max) => Math.max(0, Math.min(max, Math.trunc(Number(v)) || 0));
  return { hits: n(x?.hits, 9999), heads: n(x?.heads, 9999), damage: n(x?.damage, 99999), kos: n(x?.kos, 999), hp: n(x?.hp, MAX_HP) };
}
