// DEAD END 画面と死亡図鑑。死亡の一覧は data/endings.json にある。
import { S } from './state.js';
import { fetchJson } from './scenario.js';
import * as sound from './sound.js';
import { $, showScreen, openOverlay, escapeHtml, armAfter } from './ui.js';

let list = [];   // [{ id, chapter, title, cause, hint }]
let endings = [];

export async function loadAll() {
  const data = await fetchJson('data/endings.json');
  list = data.dead || [];
  endings = data.endings || [];
}

export function ids() {
  return list.map((d) => d.id);
}

export function has(id) {
  return list.some((d) => d.id === id);
}

function fill(s) {
  const g = S.game;
  return String(s || '').replaceAll('{主人公}', g.names.hero).replaceAll('{ライバル}', g.names.rival);
}

/** DEAD END を表示し、「retry」か「title」を返す */
export function show(id) {
  const d = list.find((x) => x.id === id) || { title: '不明な死', cause: '' };
  const g = S.game;
  $('#dead-name').textContent = '―― ' + fill(d.title) + ' ――';
  $('#dead-cause').textContent = d.cause ? '死因：' + fill(d.cause) : '';
  const known = Object.keys(g.deathBook).length;
  const times = g.deathBook[id] || 1;
  $('#dead-book').textContent = `死亡図鑑に記録された（${known} / ${list.length} 種）` + (times > 1 ? `　この死は${times}回目` : '');
  const retry = document.querySelector('[data-act="dead-retry"]');
  retry.textContent = g.barrier ? `結界「${g.barrier.name}」からやり直す` : '最初からやり直す';
  showScreen('dead');

  return new Promise((resolve) => {
    const r = document.querySelector('[data-act="dead-retry"]');
    const t = document.querySelector('[data-act="dead-title"]');
    const ready = armAfter(3000); // ボタンが見えるまでは押せない
    r.onclick = () => { if (ready()) { done(); resolve('retry'); } };
    t.onclick = () => { if (ready()) { done(); resolve('title'); } };
    function done() {
      r.onclick = null;
      t.onclick = null;
      sound.se('select');
    }
  });
}

/** 死亡図鑑の一覧（見つけていない死は「？？？」） */
export function openBook() {
  const g = S.game;
  const known = list.filter((d) => g.deathBook[d.id]).length;
  $('#deathbook-list').innerHTML =
    `<p class="db-count">記録：${known} / ${list.length} 種</p>` +
    list.map((d) => {
      const n = g.deathBook[d.id];
      if (!n) return `<div class="db-item unknown"><div class="db-title">？？？</div><div class="db-cause">${escapeHtml(d.chapter || '')}</div></div>`;
      return `<div class="db-item"><span class="db-times">${n}回</span><div class="db-title">${escapeHtml(fill(d.title))}</div>` +
        `<div class="db-cause">${escapeHtml(d.chapter || '')}｜${escapeHtml(fill(d.cause))}</div></div>`;
    }).join('');
  openOverlay('deathbook');
}
