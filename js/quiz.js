// 簡易クイズ（@quiz）。序章の「適性診断」と、1問だけ出すクイズ。
// 問題は data/questions/ から読み込む（プログラムには問題を書かない）。
import { S, SYSTEMS, SYSTEM_KEYS } from './state.js';
import { fetchJson } from './scenario.js';
import * as sound from './sound.js';
import { $, openOverlay, closeOverlay, escapeHtml, sleep, armAfter } from './ui.js';

// 【段階1だけの仮の扱い】問題チェック画面は段階2で作るので、
// それまでは適性診断に限り、未確認（checked: false）の問題も出す。
// 段階2で確認画面ができたら false に戻す。
const ALLOW_UNCHECKED_IN_DIAGNOSIS = true;

export const bank = { all: [], byId: {} };

export async function loadAll() {
  const idx = await fetchJson('data/questions/index.json');
  for (const file of idx.files) {
    try {
      const list = await fetchJson('data/questions/' + file);
      for (const q of list) {
        if (bank.byId[q.id]) console.warn('問題IDが重複しています:', q.id);
        bank.all.push(q);
        bank.byId[q.id] = q;
      }
    } catch (e) {
      console.error('問題ファイルが読めません:', file, e);
    }
  }
}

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
  const usable = (q) => q.part === 0 && (q.checked === true || ALLOW_UNCHECKED_IN_DIAGNOSIS);
  const list = [];
  for (const k of SYSTEM_KEYS) {
    const pool = shuffle(bank.all.filter((q) => q.subject === k && usable(q)));
    list.push(...pool.slice(0, 2));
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

/** 問題を出して、正解なら true を返す */
function ask(q, { label, cls, progress }) {
  setHead(label, cls, progress);
  const body = $('#quiz-body');
  body.scrollTop = 0;
  body.innerHTML = `<p class="q-text">${escapeHtml(q.question)}</p><div id="q-area"></div>`;
  const area = body.querySelector('#q-area');

  return new Promise((resolve) => {
    // 前の問題の「次へ」を連打しても、答えを押したことにならないようにする
    const ready = armAfter(600);
    let answered = false;
    const judge = (given) => {
      if (answered || !ready()) return;
      answered = true;
      const ok = isCorrect(q, given);
      sound.se(ok ? 'correct' : 'wrong');
      const shown = Array.isArray(q.answer) && q.type === 'order' ? q.answer.join(' ') : (Array.isArray(q.answer) ? q.answer[0] : q.answer);
      area.innerHTML =
        `<div class="q-feedback"><div class="q-mark ${ok ? 'ok' : 'ng'}">${ok ? '○' : '×'}</div>` +
        `<p class="q-answer">正解：<b>${escapeHtml(shown)}</b></p>` +
        (q.explanation ? `<p class="q-expl">${escapeHtml(q.explanation)}</p>` : '') +
        `<button class="btn primary" id="q-next">次へ</button></div>`;
      const nextReady = armAfter(500);
      const next = area.querySelector('#q-next');
      next.addEventListener('click', () => {
        if (!nextReady()) return;
        next.disabled = true;
        sound.se('select');
        resolve(ok);
      });
    };

    if (q.type === 'input') renderInput(area, judge);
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

function renderInput(area, judge) {
  area.innerHTML = `<input class="q-input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="答えを入力">` +
    `<button class="btn primary">決定</button>`;
  const input = area.querySelector('input');
  const go = () => { if (input.value.trim()) judge(input.value); };
  area.querySelector('button').addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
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

// ----- 正解の判定 -----

/** 全角・半角、大文字・小文字、空白の違いは同じとみなす */
export function normalize(s) {
  return String(s).normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[。．.]$/, '');
}

export function isCorrect(q, given) {
  if (q.type === 'order') {
    const ans = Array.isArray(q.answer) ? q.answer : String(q.answer).split(/\s+/);
    return normalize(given.join(' ')) === normalize(ans.join(' '));
  }
  const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
  if (q.type === 'input') return answers.some((a) => normalize(a) === normalize(given));
  return answers.includes(given);
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
