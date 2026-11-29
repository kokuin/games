// テスト対策：data/tests.json に書いたテストの範囲（部・単元）の問題を、5教科まぜて出す。
// 範囲表が出たら data/tests.json だけを書きかえればよい（プログラムは触らない）。
import { S, SYSTEM_KEYS } from './state.js';
import { fetchJson } from './scenario.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import * as mastery from './mastery.js';

const DAY = 24 * 60 * 60 * 1000;
let data = { current: '', tests: [] };

export async function loadAll() {
  try {
    data = await fetchJson('data/tests.json');
  } catch (e) {
    console.warn('data/tests.json が読めません', e);
    data = { current: '', tests: [] };
  }
}

/** テストの日まであと何日か（日付がなければ null。当日は 0） */
export function daysLeft(t) {
  if (!t || !t.date) return null;
  const [y, m, d] = String(t.date).split('-').map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(y, m - 1, d) - today) / DAY);
}

/** いま対策するテスト（current。日付が過ぎていたら null） */
export function current() {
  const t = (data.tests || []).find((x) => x.id === data.current);
  if (!t) return null;
  const left = daysLeft(t);
  return left != null && left < 0 ? null : t;
}

/** その問題がテストの範囲に入っているか */
export function inRange(t, q) {
  const r = (t.range || {})[q.subject];
  if (!Array.isArray(r) || q.part <= 0) return false;
  return r.some((x) => (typeof x === 'number' ? q.part === x : x === q.unit));
}

/** 範囲の確認済みの問題 */
export function pool(t) {
  return Q.filter().filter((q) => inRange(t, q));
}

/** 範囲の単元を教科ごとに（問題ファイルに書かれた順） [{ subject, units: [...] }] */
export function rangeUnits(t) {
  const out = [];
  for (const k of SYSTEM_KEYS) {
    const us = [];
    for (const q of Q.filter({ subject: k })) if (inRange(t, q) && !us.includes(q.unit)) us.push(q.unit);
    if (us.length) out.push({ subject: k, units: us });
  }
  return out;
}

/** 範囲全体の成績 { units, mastered（マスターした単元の数）, qMastered, qTotal } */
export function summary(t) {
  const g = S.game;
  let units = 0, mastered = 0, qMastered = 0, qTotal = 0;
  for (const { subject, units: us } of rangeUnits(t)) {
    for (const u of us) {
      const st = mastery.unitStats(g, subject, u);
      units++;
      if (st.done) mastered++;
      qMastered += st.mastered;
      qTotal += st.total;
    }
  }
  return { units, mastered, qMastered, qTotal };
}

/**
 * 範囲から n 問を、教科がかたよらないように選ぶ。
 * 教科ごとに、忘却の呪い → まだ覚えていない問題 → 覚えた問題 の順に優先し、刻印Lvに合った難しさで選ぶ。
 */
export function pickMixed(list, n) {
  const g = S.game;
  const bySub = {};
  for (const q of list) (bySub[q.subject] ||= []).push(q);
  const subs = Q.shuffle(Object.keys(bySub));
  const picked = [];
  const pickOne = (k) => {
    const rest = bySub[k];
    if (!rest.length) return false;
    const cursed = rest.filter((q) => (g.curses || []).includes(q.id));
    const notYet = rest.filter((q) => !mastery.isMastered(g, q));
    const from = cursed.length ? cursed : notYet.length ? notYet : rest;
    const q = Q.pickByLevel(from, g.stats[k].lv, growth.balance.difficulty?.bands);
    picked.push(q);
    rest.splice(rest.indexOf(q), 1);
    return true;
  };
  while (picked.length < n) {
    let any = false;
    for (const k of subs) {
      if (picked.length >= n) break;
      if (pickOne(k)) any = true;
    }
    if (!any) break;
  }
  return Q.shuffle(picked);
}

/** 苦手な単元（マスターしていない単元のうち、正答率が低い・覚えた割合が低い順に） */
export function weakUnits(t, max = 3) {
  const g = S.game;
  const list = [];
  for (const { subject, units: us } of rangeUnits(t)) {
    for (const u of us) {
      const st = mastery.unitStats(g, subject, u);
      if (st.done || !st.total) continue;
      list.push({ subject, unit: u, score: (st.rate ?? 50) / 100 + st.mastered / st.total });
    }
  }
  return list.sort((a, b) => a.score - b.score).slice(0, max);
}

/** 今日の試練を範囲から出す期間なら、そのテスト（date の dailyDays 日前から当日まで） */
export function dailyTest() {
  const t = current();
  const left = daysLeft(t);
  return t && left != null && t.dailyDays > 0 && left <= t.dailyDays ? t : null;
}
