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

/** 正解したときにもらえる経験値（減らす前） */
export function expFor(g, q) {
  const e = balance.exp;
  const v = e['level' + q.level] ?? e.level1;
  return Math.round(v * (g.tokui === q.subject ? e.tokuiRate : 1));
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * 正解したときの経験値と、減ったときの理由。
 * r は record() の結果（prevOk：これまでの正解回数、prevOkAt：最後に正解した時刻、lifted：呪いが解けた）。
 * 覚えた問題（日をあけずにくり返し正解）や、Lvに対して簡単すぎる問題は少なくなる。呪いを解いたときは満額。
 */
export function expGain(g, q, r) {
  const e = balance.exp;
  const full = expFor(g, q);
  if (r.lifted) return { exp: full, note: '' };
  let rate = 1;
  const notes = [];
  const rates = e.repeatRates || [1];
  const fresh = !r.prevOkAt || Date.now() - r.prevOkAt >= (e.freshDays ?? 3) * DAY;
  if (r.prevOk > 0 && !fresh) {
    const k = rates[Math.min(r.prevOk, rates.length - 1)] ?? 1;
    if (k < 1) { rate *= k; notes.push('覚えた問題'); }
  }
  const lv = g.stats[q.subject].lv;
  for (const rule of e.easy || []) {
    if (lv >= rule.minLv && (q.level || 1) === rule.level && rule.rate < 1) {
      rate *= rule.rate;
      notes.push('Lvに対して簡単');
      break;
    }
  }
  if (rate >= 1) return { exp: full, note: '' };
  return { exp: Math.max(1, Math.round(full * rate)), note: notes.join('・') + '：' + (rate >= 0.1 ? Math.round(rate * 10) + '割' : 'ごく少し') };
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
  const prevOk = h.ok;
  const prevOkAt = h.okAt || 0;
  if (ok) { h.ok++; h.okAt = Date.now(); }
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
  return { forgotten, cursed, lifted, prevOk, prevOkAt };
}
