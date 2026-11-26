// 背景の切り替えと、画面の揺れ・光などの演出。
import * as atmosphere from './atmosphere.js';

// css/bg.css にある背景の名前
export const BG_NAMES = [
  'black', 'title', 'school_night', 'night_corridor', 'classroom_night',
  'stairs', 'rooftop', 'void', 'awaken', 'dawn',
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

export const FX_NAMES = ['flash', 'redflash', 'shake', 'kokuin'];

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
    default:
      console.warn('知らない演出です:', name);
  }
}
