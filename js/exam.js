// 筆記試験（物語の @exam）：決めた部の問題を、5系統から順に出し、合格ラインに届いたかを返す。
// 出すのは確認済みの問題だけ。難しさは系統の刻印Lvに合わせる。正解すれば経験値も入る。
import { S, SYSTEMS, SYSTEM_KEYS } from './state.js';
import * as sound from './sound.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import * as answer from './answer.js';
import { ask } from './quiz.js';
import { $, openOverlay, closeOverlay, escapeHtml, armAfter } from './ui.js';

/**
 * 試験をする。{ passed, score, total, skipped } を返す。
 * part：部、count：問題数、passLine：合格に必要な正解数
 */
export async function run(part, count, passLine) {
  const g = S.game;
  const pools = {};
  for (const k of SYSTEM_KEYS) pools[k] = Q.filter({ subject: k, part });
  const subjects = Q.shuffle(SYSTEM_KEYS.filter((k) => pools[k].length));
  if (!subjects.length) return { passed: true, score: 0, total: 0, skipped: true };

  // 5系統を順番に回して出す（同じ問題は出さない）
  const list = [];
  for (let i = 0; list.length < count && i < count * 5; i++) {
    const k = subjects[i % subjects.length];
    const left = pools[k].filter((q) => !list.includes(q));
    if (!left.length) continue;
    list.push(Q.pickByLevel(left, g.stats[k].lv, growth.balance.difficulty?.bands));
  }

  const tally = answer.newTally();
  openOverlay('quiz');
  let score = 0;
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    const ok = await ask(q, {
      label: '筆記試験：' + SYSTEMS[q.subject].name,
      cls: 'c-' + q.subject,
      progress: `${i + 1} / ${list.length}`,
      onAnswer: (o) => answer.process(g, q, o, tally),
    });
    if (ok) score++;
  }
  const passed = score >= Math.min(passLine, list.length);
  await showResult(score, list.length, passLine, passed, tally);
  closeOverlay('quiz');
  return { passed, score, total: list.length, skipped: false };
}

function showResult(score, total, passLine, passed, tally) {
  $('#quiz-badge').textContent = '筆記試験　結果';
  $('#quiz-badge').className = 'quiz-badge ' + (passed ? 'c-soc' : 'c-jpn');
  $('#quiz-progress').textContent = '';
  const body = $('#quiz-body');
  body.innerHTML =
    `<div class="exam-result ${passed ? 'pass' : 'fail'}">` +
    `<p class="exam-score">${score}<small> / ${total} 問正解</small></p>` +
    `<p class="exam-line">合格ライン：${escapeHtml(String(passLine))}問</p>` +
    `<p class="exam-stamp">${passed ? '合格' : '不合格'}</p>` +
    answer.summaryHtml(S.game, tally) +
    `</div><button class="btn primary" id="exam-ok">次へ</button>`;
  sound.se(passed ? 'barrier' : 'wrong');
  return new Promise((resolve) => {
    const ready = armAfter(1200);
    body.querySelector('#exam-ok').addEventListener('click', () => {
      if (!ready()) return;
      sound.se('select');
      resolve();
    });
  });
}
