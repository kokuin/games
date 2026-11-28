// 単元マスター：問題ごとの解答の記録（全セーブ共通）から、「覚えた問題」と単元ごとの正解率を数える。
// 覚えた問題＝これまでに2回以上正解していて、いちばん最近の答えも正解だった問題。
// 単元マスター＝その単元の確認済みの問題を、すべて覚えた状態。
import * as Q from './questions.js';

export function isMastered(g, q) {
  const h = (g.history || {})[q.id];
  return !!h && (h.ok || 0) >= 2 && h.last === 1;
}

/** 単元の成績 { total, mastered, ok, ng, rate（正解率％、答えていなければ null）, done（マスター） } */
export function unitStats(g, subject, unit) {
  const qs = Q.filter({ subject, unit: unit || undefined }).filter((q) => q.part > 0);
  let mastered = 0, ok = 0, ng = 0;
  for (const q of qs) {
    if (isMastered(g, q)) mastered++;
    const h = (g.history || {})[q.id];
    if (h) { ok += h.ok || 0; ng += h.ng || 0; }
  }
  return {
    total: qs.length,
    mastered,
    ok,
    ng,
    rate: ok + ng ? Math.round((ok * 100) / (ok + ng)) : null,
    done: qs.length > 0 && mastered === qs.length,
  };
}

/** すべての単元（確認済みの問題がある、部1〜5の単元） */
export function allUnits() {
  const seen = new Set();
  const list = [];
  for (const q of Q.filter()) {
    if (q.part <= 0) continue;
    const key = q.subject + '|' + q.unit;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ subject: q.subject, unit: q.unit });
  }
  return list;
}

/** マスターした単元の数 { mastered, total } */
export function masteredUnits(g) {
  const units = allUnits();
  return { mastered: units.filter((u) => unitStats(g, u.subject, u.unit).done).length, total: units.length };
}
