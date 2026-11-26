// 名前入力。主人公とライバルの名前を決める（1周クリアまで変更不可）。
import { S } from './state.js';
import * as sound from './sound.js';
import { $, showScreen, dialog, charLength } from './ui.js';

const DEFAULT_RIVAL = '黒鉄 ジン';
const MAX = 8;

let handlers = null;

export function init() {
  document.querySelector('[data-act="names-ok"]').addEventListener('click', submit);
  document.querySelector('[data-act="names-back"]').addEventListener('click', () => {
    sound.se('select');
    handlers && handlers.back();
  });
  ['#in-hero', '#in-rival'].forEach((id) =>
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }));
}

/** 名前入力画面を開く。決まったら onDone、もどるで onBack */
export function open({ onDone, onBack }) {
  handlers = { done: onDone, back: onBack };
  $('#in-hero').value = '';
  $('#in-rival').value = DEFAULT_RIVAL;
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
  const hero = $('#in-hero').value.trim();
  const rival = $('#in-rival').value.trim();
  const msg = check('主人公の名前', hero) || check('ライバルの名前', rival) ||
    (hero === rival ? '二人に同じ名前は付けられません' : '');
  $('#names-error').textContent = msg;
  if (msg) return;

  const ok = await dialog(
    `主人公：${hero}\nライバル：${rival}\n\nこの名前は、1周クリアするまで\n変えられません。`,
    [
      { label: 'この名前で決定', value: true, primary: true },
      { label: '直す', value: false },
    ],
  );
  if (!ok) return;
  S.game.names = { hero, rival };
  handlers && handlers.done();
}
