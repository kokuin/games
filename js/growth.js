// 成長の仕組み：経験値・刻印Lv・基礎力・解答の記録・忘却の呪い。
// 数値は data/balance.json から読む。
import { SYSTEM_KEYS } from './state.js';

export const balance = {};

export async function loadBalance() {
  const res = await fetch('data/balance.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('data/balance.json が読めません');
  Object.assign(balance, await res.json());
}

/** Lv n から n+1 に上がるのに必要な経験値 */
export function expToNext(lv) {
  const { base, step } = balance.level;
  return base + step * (lv - 1);
}

/** 正解したときにもらえる経験値 */
export function expFor(g, q) {
  const e = balance.exp;
  const v = e['level' + q.level] ?? e.level1;
  return Math.round(v * (g.tokui === q.subject ? e.tokuiRate : 1));
}

/** 経験値を足して、Lvを上げる。{ gained, before, after } を返す */
export function addExp(g, subject, amount) {
  const st = g.stats[subject];
  const before = st.lv;
  st.exp += amount;
  while (st.lv < balance.level.max && st.exp >= expToNext(st.lv)) {
    st.exp -= expToNext(st.lv);
    st.lv++;
  }
  if (st.lv >= balance.level.max) st.exp = 0;
  return { gained: amount, before, after: st.lv };
}

/** 基礎力＝5系統の最低Lv */
export function baseLevel(g) {
  return Math.min(...SYSTEM_KEYS.map((k) => g.stats[k].lv));
}

/** いちばん低い系統（同じなら経験値が少ない方）。看破で使う */
export function weakest(g) {
  return [...SYSTEM_KEYS].sort((a, b) =>
    g.stats[a].lv - g.stats[b].lv || g.stats[a].exp - g.stats[b].exp)[0];
}

/**
 * 解答を記録し、呪いを付けたり外したりする。
 * 以前に正解したことのある問題を間違えたら forgotten: true（強めの演出に使う）。
 */
export function record(g, q, ok) {
  g.history ||= {};
  g.curses ||= [];
  const h = (g.history[q.id] ||= { ok: 0, ng: 0 });
  const forgotten = !ok && h.ok > 0;
  if (ok) h.ok++;
  else h.ng++;
  h.last = ok ? 1 : 0;

  let cursed = false;
  let lifted = false;
  const i = g.curses.indexOf(q.id);
  if (ok && i >= 0) {
    g.curses.splice(i, 1);
    lifted = true;
  } else if (!ok && i < 0) {
    g.curses.push(q.id);
    cursed = true;
  }
  return { forgotten, cursed, lifted };
}
