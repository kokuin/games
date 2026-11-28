// 背景の切り替えと、画面の揺れ・光などの演出。
import * as atmosphere from './atmosphere.js';

// css/bg.css にある背景の名前
export const BG_NAMES = [
  'black', 'title', 'school_night', 'night_corridor', 'classroom_night',
  'stairs', 'rooftop', 'void', 'awaken', 'dawn',
  'academy_hall', 'archive', 'seal_door',
  'night_street', 'bookshop', 'moon_library',
  'exam_hall', 'festival', 'shrine', 'infirmary',
  'world_archive', 'blank_room', 'greenhouse', 'lethe_stacks',
  'volcano', 'mirror_hall', 'oblivion_gate', 'japan_road', 'strata_cliff',
  'oblivion_world', 'cathedral', 'throne',
];

let currentBg = 'title';

export function setBg(name, instant = false) {
  if (!BG_NAMES.includes(name)) {
    console.warn('知らない背景です:', name, '（真っ暗にします）');
    name = 'black';
  }
  atmosphere.setMode(name);
  if (name === currentBg) return;
  currentBg = name;
  const el = document.getElementById('bg');
  const apply = () => { el.className = 'bg bg-' + name; };
  if (instant) {
    apply();
    el.classList.remove('fading');
    return;
  }
  el.classList.add('fading');
  setTimeout(() => {
    apply();
    setTimeout(() => el.classList.remove('fading'), 30);
  }, 450);
}

export const FX_NAMES = ['flash', 'redflash', 'shake', 'kokuin', 'forget', 'quake', 'blackout'];

/**
 * 忘却の演出：以前は正解していた問題を間違えたとき。
 * 画面にひびが走り、赤く明滅し、「忘却」の文字が乱れて浮かぶ。クイズ画面より手前に出す。
 */
export function forget(word = '忘却') {
  const app = document.getElementById('app');
  const box = document.createElement('div');
  box.className = 'fx-forget';
  // ひび：画面のどこか1点から、ぎざぎざの線が四方へ走る
  const cx = 30 + Math.random() * 40;
  const cy = 30 + Math.random() * 30;
  let paths = '';
  const n = 9;
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    let x = cx, y = cy, d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
    for (let s = 0; s < 9; s++) {
      a += (Math.random() - 0.5) * 0.7;
      const len = 4 + Math.random() * 9;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    paths += `<path d="${d}" style="animation-delay:${(i * 0.025).toFixed(3)}s"/>`;
  }
  box.innerHTML =
    `<div class="forget-vignette"></div>` +
    `<svg class="forget-cracks" viewBox="0 0 100 100" preserveAspectRatio="none">${paths}</svg>` +
    `<div class="forget-word" data-t="${word}">${word}</div>`;
  app.appendChild(box);
  fx('shake');
  setTimeout(() => fx('shake'), 300);
  setTimeout(() => box.remove(), 2700);
}

export function fx(name) {
  const layer = document.getElementById('fx');
  const flash = (cls) => {
    const d = document.createElement('div');
    d.className = 'fx-flash ' + cls;
    layer.appendChild(d);
    setTimeout(() => d.remove(), 800);
  };
  switch (name) {
    case 'flash': flash('white'); break;
    case 'redflash': flash('red'); break;
    case 'shake': {
      const app = document.getElementById('app');
      app.classList.remove('shake');
      void app.offsetWidth;
      app.classList.add('shake');
      setTimeout(() => app.classList.remove('shake'), 550);
      break;
    }
    case 'kokuin':
      flash('gold');
      atmosphere.awaken();
      break;
    case 'forget':
      forget();
      break;
    case 'quake': {
      // 大きく長い揺れ（最終決戦の段階の切りかわりなど）
      const app = document.getElementById('app');
      app.classList.remove('quake');
      void app.offsetWidth;
      app.classList.add('quake');
      flash('red');
      setTimeout(() => app.classList.remove('quake'), 1600);
      break;
    }
    case 'blackout': {
      // 一瞬、真っ暗になってから戻る
      const d = document.createElement('div');
      d.className = 'fx-blackout';
      layer.appendChild(d);
      setTimeout(() => d.remove(), 1800);
      break;
    }
    default:
      console.warn('知らない演出です:', name);
  }
}
