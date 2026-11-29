// 今日の試練：1日1回、10問ほどの復習。忘却の呪い・しばらく解いていない問題・いちばん細い紋の系統から選ぶ。
// 続けた日数（連続記録）は全セーブ共通（profile.daily）。数は data/balance.json の daily。
import * as profile from './profile.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import * as tests from './tests.js';

const DAY = 24 * 60 * 60 * 1000;

function dateKey(d = new Date()) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const today = () => dateKey();
const yesterday = () => dateKey(new Date(Date.now() - DAY));

function cfg() {
  return { count: 10, curse: 4, stale: 3, bonusExp: 30, ...(growth.balance.daily || {}) };
}

function state() {
  const p = profile.get();
  p.daily ||= {};
  p.daily = { date: '', ids: [], done: false, score: 0, last: '', streak: 0, best: 0, total: 0, ...p.daily };
  return p.daily;
}

/** いまの連続日数（昨日か今日に達成していなければ 0） */
export function status() {
  const d = state();
  const alive = d.last === today() || d.last === yesterday();
  return { doneToday: d.date === today() && d.done, streak: alive ? d.streak : 0, best: d.best, total: d.total };
}

/** 今日の問題（まだ作っていなければ作る） */
export function todaysQuestions(g) {
  const d = state();
  if (d.date !== today() || !d.ids.length) {
    const c = cfg();
    const chosen = [];
    const add = (q) => { if (q && !chosen.includes(q)) chosen.push(q); };
    const checked = Q.filter().filter((q) => q.part > 0);
    // テストの直前（data/tests.json の dailyDays）は、テスト範囲から出す
    const test = tests.dailyTest();
    const range = test ? tests.pool(test) : [];
    if (test && range.length >= c.count) {
      Q.shuffle((g.curses || []).map((id) => Q.bank.byId[id]).filter((q) => q && q.checked && tests.inRange(test, q))).slice(0, c.curse).forEach(add);
      tests.pickMixed(range.filter((q) => !chosen.includes(q)), c.count - chosen.length).forEach(add);
      Object.assign(d, { date: today(), ids: Q.shuffle(chosen).map((q) => q.id), done: false, score: 0 });
      profile.save();
      return d.ids.map((id) => Q.bank.byId[id]).filter(Boolean);
    }
    // 1. 忘却の呪い
    Q.shuffle((g.curses || []).map((id) => Q.bank.byId[id]).filter((q) => q && q.checked)).slice(0, c.curse).forEach(add);
    // 2. しばらく解いていない問題（正解したことがあり、最後の正解から何日もたっている）
    const freshDays = growth.balance.exp?.freshDays ?? 3;
    const stale = checked.filter((q) => {
      const h = (g.history || {})[q.id];
      return h && h.ok > 0 && h.okAt && Date.now() - h.okAt >= freshDays * DAY;
    });
    Q.shuffle(stale).slice(0, c.stale).forEach(add);
    // 3. 残りは、いちばん細い紋の系統から、刻印Lvに合った難しさで
    const weak = growth.weakest(g);
    let pool = checked.filter((q) => q.subject === weak && !chosen.includes(q));
    while (chosen.length < c.count && pool.length) {
      const q = Q.pickByLevel(pool, g.stats[weak].lv, growth.balance.difficulty?.bands);
      add(q);
      pool = pool.filter((x) => x !== q);
    }
    // 足りなければ、ほかの系統から
    Q.shuffle(checked.filter((q) => !chosen.includes(q))).slice(0, Math.max(0, c.count - chosen.length)).forEach(add);
    Object.assign(d, { date: today(), ids: Q.shuffle(chosen).map((q) => q.id), done: false, score: 0 });
    profile.save();
  }
  return d.ids.map((id) => Q.bank.byId[id]).filter(Boolean);
}

/**
 * 今日の試練を終えた。連続日数を数え、完了のごほうび（いちばん細い紋に経験値）を渡す。
 * { first（今日はじめての達成）, streak, bonus: { subject, exp } | null } を返す。
 */
export function complete(g, score) {
  const d = state();
  const first = !(d.date === today() && d.done);
  let bonus = null;
  if (first) {
    d.done = true;
    d.score = score;
    d.total = (d.total || 0) + 1;
    d.streak = d.last === yesterday() ? (d.streak || 0) + 1 : d.last === today() ? d.streak : 1;
    d.last = today();
    d.best = Math.max(d.best || 0, d.streak);
    const weak = growth.weakest(g);
    const exp = cfg().bonusExp;
    if (exp > 0) {
      growth.addExp(g, weak, exp);
      bonus = { subject: weak, exp };
    }
    profile.save();
  }
  return { first, streak: d.streak, bonus };
}
