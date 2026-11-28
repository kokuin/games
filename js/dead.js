// DEAD END 画面と死亡図鑑。死亡の一覧は data/endings.json にある。
import { S, SYSTEMS, fillNames } from './state.js';
import { fetchJson } from './scenario.js';
import * as sound from './sound.js';
import * as growth from './growth.js';
import { $, showScreen, openOverlay, escapeHtml, armAfter } from './ui.js';

let list = [];   // [{ id, chapter, title, cause, hint }]
let endings = [];
let rescue = {}; // 修行を勧めるセリフ（data/rescue.json）

export async function loadAll() {
  const data = await fetchJson('data/endings.json');
  list = data.dead || [];
  endings = data.endings || [];
  try {
    rescue = await fetchJson('data/rescue.json');
  } catch (e) {
    console.warn('data/rescue.json が読めません', e);
  }
}

export function endingInfo(id) {
  return endings.find((e) => e.id === id) || null;
}

export function endingIds() {
  return endings.map((e) => e.id);
}

export function ids() {
  return list.map((d) => d.id);
}

export function has(id) {
  return list.some((d) => d.id === id);
}

function fill(s) {
  const g = S.game;
  return fillNames(s, g).replaceAll('{弱点}', SYSTEMS[growth.weakest(g)].name);
}

/**
 * DEAD END を表示し、「retry」「train」「title」のどれかを返す。
 * deaths：同じ結界から死んだ回数。多いと救済（ヒント、修行を勧めるセリフ）が出る。
 */
export function show(id, { deaths = 1 } = {}) {
  const d = list.find((x) => x.id === id) || { title: '不明な死', cause: '' };
  const g = S.game;
  const rs = growth.balance.rescue || { hintAfter: 3, adviceAfter: 5 };
  $('#dead-name').textContent = '―― ' + fill(d.title) + ' ――';
  $('#dead-cause').textContent = d.cause ? '死因：' + fill(d.cause) : '';
  const known = Object.keys(g.deathBook).length;
  const times = g.deathBook[id] || 1;
  $('#dead-book').textContent = `死亡図鑑に記録された（${known} / ${list.length} 種）` + (times > 1 ? `　この死は${times}回目` : '');

  // 救済：同じ結界から何度も死んだら、ヒント → 修行を勧めるセリフ
  const hint = $('#dead-hint');
  hint.hidden = !(deaths >= rs.hintAfter && d.hint);
  hint.textContent = d.hint ? 'ヒント：' + fill(d.hint) : '';
  const adv = $('#dead-advice');
  const showAdvice = deaths >= rs.adviceAfter;
  adv.hidden = !showAdvice;
  if (showAdvice) {
    const lines = rescue[d.chapter] || rescue.default || [];
    const a = lines[Math.floor(Math.random() * lines.length)] || { speaker: '', text: '修行で、弱き紋を育てよう。' };
    adv.querySelector('.dead-advice-name').textContent = fill(a.speaker);
    adv.querySelector('.dead-advice-text').textContent = fill(a.text);
  }
  const trainBtn = document.querySelector('[data-act="dead-train"]');
  trainBtn.hidden = !showAdvice;

  const retry = document.querySelector('[data-act="dead-retry"]');
  retry.textContent = g.barrier ? `結界「${g.barrier.name}」からやり直す` : '最初からやり直す';
  showScreen('dead');

  return new Promise((resolve) => {
    const r = document.querySelector('[data-act="dead-retry"]');
    const t = document.querySelector('[data-act="dead-title"]');
    const ready = armAfter(3000); // ボタンが見えるまでは押せない
    r.onclick = () => { if (ready()) { done(); resolve('retry'); } };
    t.onclick = () => { if (ready()) { done(); resolve('title'); } };
    trainBtn.onclick = () => { if (ready()) { done(); resolve('train'); } };
    function done() {
      r.onclick = null;
      t.onclick = null;
      trainBtn.onclick = null;
      sound.se('select');
    }
  });
}

/** 死亡図鑑の一覧（見つけていない死は「？？？」） */
export function openBook() {
  const g = S.game;
  const known = list.filter((d) => g.deathBook[d.id]).length;
  // 見たエンディング（全セーブ共通）
  const seen = g.endingsSeen || [];
  const endHtml = endings.length
    ? `<p class="db-count">エンディング：${endings.filter((e) => seen.includes(e.id)).length} / ${endings.length}</p>` +
      endings.map((e) => (seen.includes(e.id)
        ? `<div class="db-item ending"><div class="db-title">${escapeHtml(e.type)}「${escapeHtml(e.title)}」</div></div>`
        : `<div class="db-item unknown"><div class="db-title">？？？</div><div class="db-cause">${escapeHtml(e.type)}</div></div>`)).join('') +
      '<hr class="db-sep">'
    : '';
  $('#deathbook-list').innerHTML = endHtml +
    `<p class="db-count">記録：${known} / ${list.length} 種</p>` +
    list.map((d) => {
      const n = g.deathBook[d.id];
      if (!n) return `<div class="db-item unknown"><div class="db-title">？？？</div><div class="db-cause">${escapeHtml(d.chapter || '')}</div></div>`;
      return `<div class="db-item"><span class="db-times">${n}回</span><div class="db-title">${escapeHtml(fill(d.title))}</div>` +
        `<div class="db-cause">${escapeHtml(d.chapter || '')}｜${escapeHtml(fill(d.cause))}</div></div>`;
    }).join('');
  openOverlay('deathbook');
}
