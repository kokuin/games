// 「タップしてスタート」とタイトル画面。
import { S, newGame } from './state.js';
import * as sound from './sound.js';
import * as effects from './effects.js';
import * as names from './names.js';
import * as novel from './novel.js';
import * as save from './save.js';
import * as settings from './settings.js';
import * as profile from './profile.js';
import { $, showScreen, dialog } from './ui.js';

export function init() {
  // タップしてスタート：ここで音を有効にする
  $('#screen-start').addEventListener('click', () => {
    if (!$('#start-msg').classList.contains('ready')) return;
    sound.unlock();
    sound.se('select');
    show();
  });

  document.querySelector('[data-act="new"]').addEventListener('click', () => {
    sound.se('select');
    // 強さ（刻印Lvなど）は全セーブ共通。はじめからでも引き継がれる
    S.game = profile.bind(newGame());
    S.slot = null;
    names.open({
      onDone: () => novel.startNew(),
      onBack: () => show(),
    });
  });
  document.querySelector('[data-act="continue"]').addEventListener('click', () => {
    sound.se('select');
    save.openSlots('load');
  });
  document.querySelector('[data-act="train"]').addEventListener('click', () => {
    sound.se('select');
    if (!save.hasAnySave()) {
      dialog('修行には記録（セーブ）が必要です。\n\n「はじめから」で序章を遊び、\n最後の画面の「ここまでを記録する」で\nセーブしてから来てください。');
      return;
    }
    save.openSlots('train');
  });
  document.querySelector('[data-act="settings"]').addEventListener('click', () => {
    sound.se('select');
    settings.open();
  });
}

/** データの読み込みが終わったら「タップしてスタート」にする */
export function ready() {
  const m = $('#start-msg');
  m.textContent = 'タップしてスタート';
  m.classList.add('ready');
}

export function loadFailed(msg) {
  const m = $('#start-msg');
  m.textContent = msg;
  m.classList.add('error');
}

/** タイトル画面を表示する */
export function show() {
  effects.setBg('title');
  sound.bgm('drone_low');
  showScreen('title');
}

/** 物語ファイルの書き間違いをタイトルに表示する（親が直すときの手がかり） */
export function showDataErrors(errors) {
  const w = $('#data-warn');
  if (!errors.length) { w.hidden = true; return; }
  w.hidden = false;
  w.textContent = `データの書き間違いが ${errors.length} 件あります：\n` + errors.slice(0, 10).join('\n') +
    (errors.length > 10 ? `\n……ほか ${errors.length - 10} 件` : '');
}
