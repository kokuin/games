// 人物の絵（立ち絵）。物語でその人物が話しているあいだ、メッセージ枠の上に絵を出す。
// どの話者にどの絵を出すかは data/characters.json に書く（プログラムを触らずに足せる）。
import { fetchJson } from './scenario.js';

let data = { portraits: {}, hero: '' };
let el = null;
let current = '';

export async function loadAll() {
  try {
    data = { portraits: {}, hero: '', ...(await fetchJson('data/characters.json')) };
  } catch (e) {
    console.warn('data/characters.json が読めません', e);
  }
  // 先に読みこんでおく（話し始めたときに絵が遅れて出ないように）
  for (const src of [...Object.values(data.portraits || {}), data.hero].filter(Boolean)) {
    const img = new Image();
    img.src = src;
  }
}

/** 主人公の絵（修行の画面などで使う） */
export function heroImage() {
  return data.hero || '';
}

function node() {
  if (!el) el = document.getElementById('portrait');
  return el;
}

/** 話者（物語ファイルに書いた名前。{ライバル} などはそのまま）に合わせて絵を出す。絵のない話者なら消す */
export function show(speaker) {
  const src = (data.portraits || {})[speaker] || '';
  const box = node();
  if (!box) return;
  if (!src) { hide(); return; }
  if (src === current && box.classList.contains('show')) return;
  current = src;
  const img = box.querySelector('img');
  box.classList.remove('show');
  img.onload = () => { if (current === src) box.classList.add('show'); };
  img.src = src;
  if (img.complete && img.naturalWidth) box.classList.add('show');
}

export function hide() {
  const box = node();
  current = '';
  if (box) box.classList.remove('show');
}
