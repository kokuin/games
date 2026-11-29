// 簡易クイズ（@quiz）。序章の「適性診断」と、1問だけ出すクイズ。
// 問題は data/questions/ から読み込む（プログラムには問題を書かない）。
import { S, SYSTEMS, SYSTEM_KEYS } from './state.js';
import * as sound from './sound.js';
import { bank, filter, isCorrect, answerText, shuffle } from './questions.js';
import { $, openOverlay, closeOverlay, escapeHtml, sleep, armAfter } from './ui.js';

/** 物語の @quiz 名 が実行できるか */
export function exists(name) {
  return name === '適性診断' || !!bank.byId[name];
}

export async function run(name) {
  openOverlay('quiz');
  try {
    if (name === '適性診断') return await diagnosis();
    const q = bank.byId[name];
    if (!q) return null;
    return await ask(q, { label: SYSTEMS[q.subject]?.name || '', cls: 'c-' + q.subject, progress: '' });
  } finally {
    closeOverlay('quiz');
  }
}

// ----- 適性診断：5系統から2問ずつ。一番正解した系統が特異になる -----
async function diagnosis() {
  // 確認済みの問題を優先。系統ごとに2問に満たないときだけ、未確認の問題で補う
  // （序章を遊べなくならないようにするため）。
  const list = [];
  for (const k of SYSTEM_KEYS) {
    const checked = shuffle(filter({ subject: k, part: 0 }));
    const unchecked = shuffle(filter({ subject: k, part: 0, checkedOnly: false }).filter((q) => !q.checked));
    list.push(...checked.concat(unchecked).slice(0, 2));
  }
  const score = Object.fromEntries(SYSTEM_KEYS.map((k) => [k, 0]));
  const total = Object.fromEntries(SYSTEM_KEYS.map((k) => [k, 0]));

  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    total[q.subject]++;
    const ok = await ask(q, {
      label: SYSTEMS[q.subject].name + '（' + SYSTEMS[q.subject].subject + '）',
      cls: 'c-' + q.subject,
      progress: `${i + 1} / ${list.length}`,
    });
    if (ok) score[q.subject]++;
  }

  // 結果
  const max = Math.max(...SYSTEM_KEYS.map((k) => score[k]));
  const top = SYSTEM_KEYS.filter((k) => score[k] === max);
  setHead('診断結果', 'c-jpn', '');
  const body = $('#quiz-body');
  body.innerHTML = `<p class="q-title">汝に刻まれしもの</p>` + SYSTEM_KEYS.map((k) =>
    `<div class="q-result-row c-${k}"><span class="q-result-name">${SYSTEMS[k].name}</span>` +
    `<span class="q-result-bar"><i style="width:0%" data-w="${total[k] ? (score[k] / total[k]) * 100 : 0}"></i></span>` +
    `<span class="q-result-num">${score[k]}/${total[k]}</span></div>`).join('') + '<div id="q-pick"></div>';
  await sleep(50);
  body.querySelectorAll('.q-result-bar i').forEach((b) => { b.style.width = b.dataset.w + '%'; });
  await sleep(1300);

  let tokui;
  if (top.length === 1) {
    tokui = top[0];
    await pickButton(`特異系統：${SYSTEMS[tokui].name}`, [{ label: '刻む', value: tokui }], 'c-' + tokui);
  } else {
    tokui = await pickButton(
      '同じ数だけ正解した系統があります。\nどれを特異系統にするか、選んでください。',
      top.map((k) => ({ label: `${SYSTEMS[k].name}（${SYSTEMS[k].subject}）`, value: k, cls: 'c-' + k })),
    );
  }
  S.game.tokui = tokui;
  S.game.diagnosis = score; // 診断の記録（参考用）
  sound.se('awaken');
  return true;
}

function pickButton(msg, options, msgCls = '') {
  return new Promise((resolve) => {
    const box = $('#q-pick');
    box.innerHTML = `<p class="q-title ${msgCls}" style="white-space:pre-wrap">${escapeHtml(msg)}</p><div class="q-choices"></div>`;
    const wrap = box.querySelector('.q-choices');
    const ready = armAfter(600);
    let done = false;
    for (const o of options) {
      const b = document.createElement('button');
      b.className = 'btn primary ' + (o.cls || '');
      b.style.justifyContent = 'center';
      b.textContent = o.label;
      b.addEventListener('click', () => {
        if (done || !ready()) return;
        done = true;
        sound.se('select');
        resolve(o.value);
      });
      wrap.appendChild(b);
    }
  });
}

// ----- 1問出す -----

function setHead(label, cls, progress) {
  const badge = $('#quiz-badge');
  badge.textContent = label;
  badge.className = 'quiz-badge ' + cls;
  $('#quiz-progress').textContent = progress;
}

/**
 * 問題を出して、正解なら true を返す。
 * onAnswer(ok) を渡すと、答えた直後に呼ぶ（修行・バトルで経験値や演出を入れるため）。
 *   戻り値 { html: 結果欄に足す文, silent: 正解・不正解の音を鳴らさない, wait: 「次へ」を押せるまでのミリ秒 }
 */
export function ask(q, { label, cls, progress, onAnswer, timeLimit = 0 }) {
  // 難易度を★で表示（★＝やさしい、★★★＝難しい）
  setHead(label + '　' + '★'.repeat(q.level || 1), cls, progress);
  const body = $('#quiz-body');
  body.scrollTop = 0;
  body.innerHTML = (timeLimit ? `<div class="q-timer"><i style="animation-duration:${timeLimit}s"></i></div>` : '') +
    `<p class="q-text">${escapeHtml(q.question)}</p><div id="q-area"></div>`;
  const area = body.querySelector('#q-area');

  return new Promise((resolve) => {
    // 前の問題の「次へ」を連打しても、答えを押したことにならないようにする
    const ready = armAfter(600);
    let answered = false;
    let timer = null;
    // ボス戦などの制限時間。時間切れは不正解として扱う
    if (timeLimit) timer = setTimeout(() => judge(null, true), timeLimit * 1000);
    const judge = (given, timeout = false) => {
      if (answered || (!timeout && !ready())) return;
      answered = true;
      clearTimeout(timer);
      const tbar = body.querySelector('.q-timer');
      if (tbar) tbar.classList.add('stop');
      const ok = !timeout && isCorrect(q, given);
      const extra = (onAnswer && onAnswer(ok)) || {};
      if (!extra.silent) sound.se(ok ? 'correct' : 'wrong');
      const shown = answerText(q);
      area.innerHTML =
        `<div class="q-feedback"><div class="q-mark ${ok ? 'ok' : 'ng'}">${ok ? '○' : '×'}</div>` +
        (timeout ? '<p class="q-timeout">時間切れ！</p>' : '') +
        `<p class="q-answer">正解：<b>${escapeHtml(shown)}</b></p>` +
        (extra.html || '') +
        (q.explanation ? `<p class="q-expl">${escapeHtml(q.explanation)}</p>` : '') +
        `<button class="btn primary" id="q-next">次へ</button></div>`;
      const nextReady = armAfter(extra.wait || 500);
      const next = area.querySelector('#q-next');
      next.addEventListener('click', () => {
        if (!nextReady()) return;
        next.disabled = true;
        sound.se('select');
        resolve(ok);
      });
    };

    if (q.type === 'input') renderInput(area, judge, q);
    else if (q.type === 'order') renderOrder(area, q, judge);
    else renderChoice(area, q, judge);
  });
}

function renderChoice(area, q, judge) {
  const wrap = document.createElement('div');
  wrap.className = 'q-choices';
  for (const c of shuffle([...q.choices])) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = c;
    b.addEventListener('click', () => judge(c));
    wrap.appendChild(b);
  }
  area.appendChild(wrap);
}

// 正解が数字（−12、0.38、−1/3、36π など）の問題は、画面の数字ボタンで答える。
// 問題ファイルに "keypad": false と書くと、その問題はキーボード入力にもどる（true で強制的に数字ボタン）。
const NUM_ANSWER = /^[-−－+＋]?\d+(\.\d+)?(\/\d+)?π?$/;
function usesKeypad(q) {
  if (q.keypad === false || q.keypad === true) return q.keypad;
  const first = Array.isArray(q.answer) ? q.answer[0] : q.answer;
  return NUM_ANSWER.test(String(first).trim());
}

function renderInput(area, judge, q) {
  if (q && usesKeypad(q)) return renderKeypad(area, judge, q);
  area.innerHTML = `<input class="q-input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="答えを入力">` +
    `<button class="btn primary">決定</button>`;
  const input = area.querySelector('input');
  const go = () => { if (input.value.trim()) judge(input.value); };
  area.querySelector('button').addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}

function renderKeypad(area, judge, q) {
  const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
  const hasPi = answers.some((a) => String(a).includes('π'));
  const MAX = 10;
  let val = ''; // 中では「-」を使い、表示では「−」にする
  // 4×4 のボタン。π を使わない問題では、π の場所が「全部消す」になる
  const keys = ['7', '8', '9', 'del', '4', '5', '6', 'neg', '1', '2', '3', '/', '0', '.', hasPi ? 'π' : 'clr', 'ok'];
  const LABEL = { del: '⌫', neg: '−', clr: 'C', ok: '決定' };
  area.innerHTML = `<div class="q-pad-show" aria-live="polite"><span class="q-pad-ph">数字のボタンで答えよう</span></div>` +
    `<div class="q-pad">${keys.map((k) => `<button class="btn q-key${k === 'ok' ? ' primary' : ''}${k.length > 1 ? ' fn' : ''}" data-k="${k}">${LABEL[k] || k}</button>`).join('')}</div>`;
  const show = area.querySelector('.q-pad-show');
  const draw = () => {
    show.innerHTML = val ? `<b>${escapeHtml(val.replace('-', '−'))}</b>` : '<span class="q-pad-ph">数字のボタンで答えよう</span>';
  };
  const body = () => val.replace(/^-/, '');
  const press = (k) => {
    if (k === 'ok') { if (body()) judge(val); return; }
    if (k === 'del') val = val.slice(0, -1);
    else if (k === 'clr') val = '';
    else if (k === 'neg') val = val.startsWith('-') ? val.slice(1) : '-' + val;
    else {
      const b = body();
      if (val.length >= MAX || b.endsWith('π')) return; // π のあとには何も書けない
      if (k === '.' && (/\.\d*$/.test(b) || !/\d$/.test(b))) return; // 数字のあとに1回だけ
      if (k === '/' && (b.includes('/') || !/\d$/.test(b))) return; // 分数の線は1回だけ
      if (k === 'π' && !/^$|\d$/.test(b)) return;
      val += k;
    }
    draw();
  };
  area.querySelectorAll('.q-key').forEach((b) => b.addEventListener('click', () => press(b.dataset.k)));
  // パソコンでは、キーボードの数字でも入力できる
  const onKey = (e) => {
    if (!area.isConnected || !area.querySelector('.q-pad')) { window.removeEventListener('keydown', onKey); return; }
    const map = { Enter: 'ok', Backspace: 'del', Escape: 'clr', '-': 'neg', '.': '.', '/': '/', p: 'π' };
    const k = /^[0-9]$/.test(e.key) ? e.key : map[e.key];
    if (!k || (k === 'π' && !hasPi)) return;
    e.preventDefault();
    press(k);
  };
  window.addEventListener('keydown', onKey);
}

function renderOrder(area, q, judge) {
  const picked = [];
  const tiles = shuffle(q.choices.map((t, i) => ({ t, i })));
  area.innerHTML = `<div class="q-order-ans"></div><div class="q-order-pool"></div>` +
    `<div class="q-row"><button class="btn" data-k="reset">やり直す</button><button class="btn primary" data-k="ok">決定</button></div>`;
  const ans = area.querySelector('.q-order-ans');
  const pool = area.querySelector('.q-order-pool');
  const draw = () => {
    ans.innerHTML = '';
    pool.innerHTML = '';
    picked.forEach((p, n) => {
      const b = document.createElement('button');
      b.className = 'btn small q-tile';
      b.textContent = p.t;
      b.addEventListener('click', () => { picked.splice(n, 1); draw(); });
      ans.appendChild(b);
    });
    tiles.filter((p) => !picked.includes(p)).forEach((p) => {
      const b = document.createElement('button');
      b.className = 'btn small q-tile';
      b.textContent = p.t;
      b.addEventListener('click', () => { picked.push(p); sound.se('type'); draw(); });
      pool.appendChild(b);
    });
  };
  draw();
  area.querySelector('[data-k="reset"]').addEventListener('click', () => { picked.length = 0; draw(); });
  area.querySelector('[data-k="ok"]').addEventListener('click', () => {
    if (picked.length === q.choices.length) judge(picked.map((p) => p.t));
  });
}

