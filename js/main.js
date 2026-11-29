// 起動：データを読み込み、各画面をつなぐ。
import * as atmosphere from './atmosphere.js';
import * as effects from './effects.js';
import * as sound from './sound.js';
import * as settings from './settings.js';
import * as sc from './scenario.js';
import * as quiz from './quiz.js';
import * as questions from './questions.js';
import * as dead from './dead.js';
import * as names from './names.js';
import * as save from './save.js';
import * as novel from './novel.js';
import * as title from './title.js';
import * as growth from './growth.js';
import * as training from './training.js';
import * as battle from './battle.js';
import * as pwa from './pwa.js';
import * as profile from './profile.js';
import * as portrait from './portrait.js';
import * as titles from './titles.js';
import * as tests from './tests.js';
import { S } from './state.js';
import { $, closeOverlay, openOverlay, confirm, toast } from './ui.js';

async function boot() {
  pwa.init();
  profile.load(); // 全セーブ共通の強さ（はじめての起動では、今あるセーブから作る）
  atmosphere.init();
  settings.init();
  names.init();
  title.init();
  novel.init({ onTitle: () => title.show() });
  save.init({
    onLoad: () => novel.resume(),
    // タイトルの「修行」：選んだ記録で修行し、1回ごとに自動で保存する
    onTrainSlot: () => training.open({ onExit: () => title.show(), autosave: () => save.writeSlot(S.slot) }),
  });
  bindOverlays();

  if (location.protocol === 'file:') {
    title.loadFailed('ファイルを直接開くとデータが読めません。\npy -m http.server 8000 で起動してください。');
    return;
  }
  try {
    await Promise.all([sc.loadAll(), questions.loadAll(), dead.loadAll(), growth.loadBalance(), battle.loadAll(), portrait.loadAll(), titles.loadAll(), tests.loadAll()]);
  } catch (e) {
    console.error(e);
    title.loadFailed('データの読み込みに失敗しました：' + e.message);
    return;
  }
  sc.validate({
    deadIds: dead.ids(),
    endingIds: dead.endingIds(),
    quizNames: quiz.exists,
    enemyExists: battle.has,
    bgNames: effects.BG_NAMES,
    bgmNames: sound.BGM_NAMES,
    seNames: sound.SE_NAMES,
    fxNames: effects.FX_NAMES,
  });
  if (sc.data.errors.length) {
    console.error('物語データの書き間違い:\n' + sc.data.errors.join('\n'));
  }
  title.showDataErrors(sc.data.errors);
  title.ready();
}

function bindOverlays() {
  // 「閉じる」ボタン
  document.querySelectorAll('.overlay [data-act="close"]').forEach((b) =>
    b.addEventListener('click', () => {
      sound.se('select');
      closeOverlay(b.closest('.overlay').id.replace('ov-', ''));
    }));

  // ノベル画面の上のボタン
  document.querySelector('[data-act="log"]').addEventListener('click', () => {
    sound.se('select');
    novel.openLog();
  });
  document.querySelector('[data-act="menu"]').addEventListener('click', () => {
    sound.se('select');
    openOverlay('menu');
  });

  // メニューの中身
  const on = (act, fn) => document.querySelector(`[data-act="${act}"]`).addEventListener('click', () => {
    sound.se('select');
    fn();
  });
  on('m-save', () => save.openSlots('save'));
  on('m-load', () => save.openSlots('load'));
  on('m-deathbook', () => dead.openBook());
  // 物語の途中からの修行：終わったら物語の続きへ戻る（自動では保存しない）
  on('m-train', () => {
    closeOverlay('menu');
    novel.stop();
    training.open({
      onExit: () => {
        toast('修行の成果は、セーブすると記録されます');
        novel.resume();
      },
    });
  });
  // 章の終わり：ここまでをセーブ
  on('end-save', () => save.openSlots('save'));

  // 自動記録：更新の直前、アプリを閉じる・別のアプリに切りかえるときに、進み具合を残す
  const saveNow = () => { try { save.writeAuto(); } catch (e) { console.warn('自動記録に失敗', e); } };
  document.addEventListener('kokuin-save-now', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.addEventListener('pagehide', saveNow);
  on('m-settings', () => settings.open());
  on('m-title', async () => {
    if (!(await confirm('タイトルに戻りますか？\nセーブしていない進み具合は消えます。'))) return;
    closeOverlay('menu');
    novel.stop();
    title.show();
  });
}

boot();
