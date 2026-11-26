// 設定画面：文字の速さ、音量、音のオン・オフ。
import { system, saveSettings } from './state.js';
import * as sound from './sound.js';
import { $, openOverlay } from './ui.js';

// 1文字を出す間隔（ミリ秒）
export const SPEED_MS = { slow: 75, normal: 42, fast: 18, instant: 0 };

export function charDelay() {
  return SPEED_MS[system.settings.textSpeed] ?? 42;
}

export function apply() {
  sound.setVolume(system.settings);
}

function render() {
  const s = system.settings;
  document.querySelectorAll('#set-speed button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.textSpeed));
  document.querySelectorAll('#set-mute button').forEach((b) => b.classList.toggle('on', (b.dataset.v === 'off') === s.mute));
  $('#set-bgm').value = s.bgm;
  $('#set-se').value = s.se;
  $('#set-bgm-v').textContent = s.bgm;
  $('#set-se-v').textContent = s.se;
}

export function init() {
  apply();
  document.querySelectorAll('#set-speed button').forEach((b) =>
    b.addEventListener('click', () => {
      system.settings.textSpeed = b.dataset.v;
      saveSettings();
      sound.se('select');
      render();
    }));
  document.querySelectorAll('#set-mute button').forEach((b) =>
    b.addEventListener('click', () => {
      system.settings.mute = b.dataset.v === 'off';
      saveSettings();
      apply();
      sound.se('select');
      render();
    }));
  $('#set-bgm').addEventListener('input', (e) => {
    system.settings.bgm = Number(e.target.value);
    apply();
    render();
  });
  $('#set-se').addEventListener('input', (e) => {
    system.settings.se = Number(e.target.value);
    apply();
    render();
  });
  $('#set-bgm').addEventListener('change', saveSettings);
  $('#set-se').addEventListener('change', () => {
    saveSettings();
    sound.se('select'); // 音量の確認用
  });
}

export function open() {
  render();
  openOverlay('settings');
}
