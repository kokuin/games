// 画面の切り替え、重ね画面、確認ダイアログ、お知らせなど共通の部品。
import * as sound from './sound.js';

export const $ = (sel) => document.querySelector(sel);

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === 'screen-' + id));
}

export function currentScreen() {
  const el = document.querySelector('.screen.active');
  return el ? el.id.replace('screen-', '') : null;
}

export function openOverlay(id) {
  $('#ov-' + id).classList.add('open');
}
export function closeOverlay(id) {
  $('#ov-' + id).classList.remove('open');
}
export function anyOverlayOpen() {
  return !!document.querySelector('.overlay.open');
}

/** 確認ダイアログ。押されたボタンの value を返す。 */
export function dialog(msg, buttons = [{ label: 'OK', value: true, primary: true }]) {
  return new Promise((resolve) => {
    $('#dialog-msg').textContent = msg;
    const box = $('#dialog-btns');
    box.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn' + (b.primary ? ' primary' : '');
      el.textContent = b.label;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        sound.se('select');
        closeOverlay('dialog');
        resolve(b.value);
      });
      box.appendChild(el);
    }
    openOverlay('dialog');
  });
}

export function confirm(msg, okLabel = 'はい', cancelLabel = 'いいえ') {
  return dialog(msg, [
    { label: okLabel, value: true, primary: true },
    { label: cancelLabel, value: false },
  ]);
}

let toastTimer = null;
export function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

/**
 * 連打で押し間違えないための待ち時間。
 * 返した関数は、ms ミリ秒たつまで false を返す（その間のタップは無視する）。
 */
export function armAfter(ms) {
  const t = performance.now() + ms;
  return () => performance.now() >= t;
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** 文字数（絵文字なども1文字として数える） */
export function charLength(s) {
  return Array.from(s).length;
}
