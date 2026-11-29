// 人物の絵（立ち絵）。物語でその人物が話しているあいだ、メッセージ枠の上に絵を出す。
// どの話者にどの絵を出すかは data/characters.json に書く（プログラムを触らずに足せる）。
import { fetchJson } from './scenario.js';

let data = { portraits: {}, hero: '', rules: [] };
let el = null;
let current = '';
let currentSpeaker = '';

export async function loadAll() {
  try {
    data = { portraits: {}, hero: '', rules: [], ...(await fetchJson('data/characters.json')) };
  } catch (e) {
    console.warn('data/characters.json が読めません', e);
  }
  // 先に読みこんでおく（話し始めたときに絵が遅れて出ないように）
  const all = [];
  for (const v of Object.values(data.portraits || {})) all.push(...(typeof v === 'string' ? [v] : Object.values(v)));
  for (const src of [...all, data.hero].filter(Boolean)) {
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

/**
 * 表情を決める。① 物語ファイルで「＠表情」と書いたもの → ② セリフの言葉（rules）に合う表情 → ③ 通常。
 * その人物にない表情は使わない。
 */
function pickFace(faces, text, face) {
  if (face && faces[face]) return faces[face];
  for (const r of data.rules || []) {
    if (faces[r.face] && (r.words || []).some((w) => String(text || '').includes(w))) return faces[r.face];
  }
  return faces['通常'] || Object.values(faces)[0] || '';
}

/** 話者（物語ファイルに書いた名前。{ライバル} などはそのまま）に合わせて絵を出す。絵のない話者なら消す */
export function show(speaker, text = '', face = null) {
  const v = (data.portraits || {})[speaker];
  const src = !v ? '' : typeof v === 'string' ? v : pickFace(v, text, face);
  const box = node();
  if (!box) return;
  if (!src) { hide(); return; }
  if (src === current && box.classList.contains('show')) return;
  const img = box.querySelector('img');
  // 同じ人物の表情が変わるだけなら、消さずに絵だけ差しかえる
  if (speaker === currentSpeaker && box.classList.contains('show')) {
    current = src;
    img.src = src;
    return;
  }
  current = src;
  currentSpeaker = speaker;
  box.classList.remove('show');
  img.onload = () => { if (current === src) box.classList.add('show'); };
  img.src = src;
  if (img.complete && img.naturalWidth) box.classList.add('show');
}

export function hide() {
  const box = node();
  current = '';
  currentSpeaker = '';
  if (box) box.classList.remove('show');
}
