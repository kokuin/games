// 名前入力。主人公とライバルの名前を決める（1周クリアまで変更不可）。
import { S } from './state.js';
import * as sound from './sound.js';
import { $, showScreen, dialog, charLength } from './ui.js';

const DEFAULT_RIVAL = { family: '黒鉄', given: 'ジン' };
const MAX = 8;

let handlers = null;

export function init() {
  document.querySelector('[data-act="names-ok"]').addEventListener('click', submit);
  document.querySelector('[data-act="names-back"]').addEventListener('click', () => {
    sound.se('select');
    handlers && handlers.back();
  });
  ['#in-hero-family', '#in-hero', '#in-rival-family', '#in-rival'].forEach((id) =>
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }));
}

/** 名前入力画面を開く。決まったら onDone、もどるで onBack */
export function open({ onDone, onBack }) {
  handlers = { done: onDone, back: onBack };
  $('#in-hero-family').value = '';
  $('#in-hero').value = '';
  $('#in-rival-family').value = DEFAULT_RIVAL.family;
  $('#in-rival').value = DEFAULT_RIVAL.given;
  $('#names-error').textContent = '';
  showScreen('names');
}

function check(label, v) {
  if (!v) return `${label}が空欄です`;
  if (charLength(v) > MAX) return `${label}は${MAX}文字までです（いま${charLength(v)}文字）`;
  if (/[{}｛｝@＠\n]/.test(v)) return `${label}に使えない記号が入っています`;
  return '';
}

async function submit() {
  sound.se('select');
  const heroFamily = $('#in-hero-family').value.trim();
  const hero = $('#in-hero').value.trim();
  const rivalFamily = $('#in-rival-family').value.trim();
  const rival = $('#in-rival').value.trim();
  const msg = check('主人公の苗字', heroFamily) || check('主人公の名前', hero) ||
    check('ライバルの苗字', rivalFamily) || check('ライバルの名前', rival) ||
    (hero === rival ? '二人に同じ名前（下の名前）は付けられません' : '');
  $('#names-error').textContent = msg;
  if (msg) return;

  const ok = await dialog(
    `主人公：${heroFamily} ${hero}\nライバル：${rivalFamily} ${rival}\n\nこの名前は、1周クリアするまで\n変えられません。`,
    [
      { label: 'この名前で決定', value: true, primary: true },
      { label: '直す', value: false },
    ],
  );
  if (!ok) return;
  S.game.names = { heroFamily, hero, rivalFamily, rival };
  handlers && handlers.done();
}
