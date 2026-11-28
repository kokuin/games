// 背景の上に重ねる「霧・粒子・紋様」を canvas に描く。
// 物語の @bg に合わせて、霧の色や粒子の量がゆっくり切り替わる。

// 背景ごとの雰囲気（fog: 霧の色, fogA: 霧の濃さ, part: 粒子の色, partN: 粒子の数, sigil: 紋様の濃さ）
const PRESETS = {
  title:            { fog: [110, 25, 55], fogA: 0.2,  part: [255, 90, 110], partN: 46, sigil: 1, sigilY: 0.3 },
  black:            { fog: [40, 10, 25],  fogA: 0.05, part: [200, 60, 80],  partN: 6,  sigil: 0 },
  school_night:     { fog: [70, 80, 130], fogA: 0.12, part: [190, 200, 240], partN: 18, sigil: 0 },
  night_corridor:   { fog: [60, 70, 120], fogA: 0.16, part: [170, 180, 230], partN: 14, sigil: 0 },
  classroom_night:  { fog: [60, 70, 110], fogA: 0.14, part: [170, 180, 230], partN: 12, sigil: 0 },
  stairs:           { fog: [50, 55, 100], fogA: 0.14, part: [170, 180, 230], partN: 10, sigil: 0 },
  rooftop:          { fog: [90, 100, 160], fogA: 0.1, part: [220, 225, 255], partN: 22, sigil: 0 },
  void:             { fog: [120, 10, 50], fogA: 0.3,  part: [255, 50, 90],  partN: 60, sigil: 0 },
  awaken:           { fog: [255, 120, 60], fogA: 0.18, part: [255, 210, 140], partN: 70, sigil: 1, sigilY: 0.42 },
  dawn:             { fog: [200, 130, 140], fogA: 0.1, part: [255, 220, 200], partN: 16, sigil: 0 },
  academy_hall:     { fog: [150, 90, 60], fogA: 0.12, part: [255, 210, 150], partN: 40, sigil: 0.35, sigilY: 0.2 },
  archive:          { fog: [90, 60, 40], fogA: 0.16, part: [220, 190, 150], partN: 30, sigil: 0 },
  seal_door:        { fog: [130, 30, 50], fogA: 0.14, part: [255, 170, 110], partN: 24, sigil: 0 },
  night_street:     { fog: [70, 75, 120], fogA: 0.12, part: [220, 220, 255], partN: 14, sigil: 0 },
  bookshop:         { fog: [150, 100, 60], fogA: 0.1, part: [255, 220, 170], partN: 26, sigil: 0 },
  moon_library:     { fog: [120, 130, 200], fogA: 0.16, part: [235, 235, 255], partN: 50, sigil: 0.25, sigilY: 0.6 },
  exam_hall:        { fog: [150, 60, 80], fogA: 0.1, part: [255, 200, 180], partN: 20, sigil: 0 },
  festival:         { fog: [200, 100, 60], fogA: 0.1, part: [255, 190, 120], partN: 36, sigil: 0 },
  shrine:           { fog: [70, 80, 140], fogA: 0.16, part: [210, 220, 255], partN: 30, sigil: 0 },
  infirmary:        { fog: [180, 170, 190], fogA: 0.06, part: [255, 250, 235], partN: 10, sigil: 0 },
  world_archive:    { fog: [60, 150, 160], fogA: 0.14, part: [170, 235, 240], partN: 44, sigil: 0.2, sigilY: 0.34 },
  blank_room:       { fog: [210, 205, 195], fogA: 0.12, part: [240, 238, 230], partN: 30, sigil: 0 },
  greenhouse:       { fog: [80, 150, 100], fogA: 0.14, part: [200, 240, 200], partN: 34, sigil: 0 },
  lethe_stacks:     { fog: [140, 30, 70], fogA: 0.2, part: [255, 120, 140], partN: 50, sigil: 0.3, sigilY: 0.6 },
  volcano:          { fog: [150, 120, 110], fogA: 0.18, part: [200, 190, 185], partN: 40, sigil: 0 },
  mirror_hall:      { fog: [150, 170, 210], fogA: 0.1, part: [230, 240, 255], partN: 36, sigil: 0 },
  oblivion_gate:    { fog: [90, 80, 130], fogA: 0.22, part: [220, 215, 240], partN: 44, sigil: 0.25, sigilY: 0.45 },
  japan_road:       { fog: [160, 120, 130], fogA: 0.1, part: [255, 220, 200], partN: 26, sigil: 0 },
  strata_cliff:     { fog: [140, 120, 100], fogA: 0.14, part: [240, 220, 180], partN: 30, sigil: 0 },
  oblivion_world:   { fog: [150, 90, 200], fogA: 0.22, part: [230, 200, 255], partN: 56, sigil: 0 },
  cathedral:        { fog: [190, 180, 210], fogA: 0.12, part: [240, 235, 250], partN: 34, sigil: 0.3, sigilY: 0.26 },
  throne:           { fog: [200, 190, 230], fogA: 0.16, part: [250, 245, 255], partN: 60, sigil: 0.35, sigilY: 0.58 },
};

const MAX_PART = 80;
let cv, cx, W = 0, H = 0;
let cur = null;      // いまの値（目標に向かって少しずつ近づく）
let target = null;
let particles = [];
let blobs = [];
let runes = [];
let burst = 0;       // 覚醒の光（1→0）
let running = false;

export function init() {
  cv = document.getElementById('atmo');
  cx = cv.getContext('2d');
  target = { ...PRESETS.title };
  cur = { ...PRESETS.title, fog: [...PRESETS.title.fog], part: [...PRESETS.title.part] };
  resize();
  window.addEventListener('resize', resize);
  for (let i = 0; i < MAX_PART; i++) particles.push(newParticle(true));
  for (let i = 0; i < 5; i++) {
    blobs.push({
      x: Math.random(), y: 0.2 + Math.random() * 0.8,
      r: 0.45 + Math.random() * 0.45,
      vx: (Math.random() - 0.5) * 0.012, vy: (Math.random() - 0.5) * 0.006,
      ph: Math.random() * 6.28,
    });
  }
  // 紋様の輪に並ぶ文字（毎回同じ形になるように固定の乱数で作る）
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 16; i++) {
    const strokes = [];
    const n = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) strokes.push([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]);
    runes.push(strokes);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !running) loop();
  });
  loop();
}

function resize() {
  const r = cv.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = r.width;
  H = r.height;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function newParticle(anywhere) {
  return {
    x: Math.random(),
    y: anywhere ? Math.random() : 1.05,
    vy: 0.012 + Math.random() * 0.03,
    sway: Math.random() * 6.28,
    r: 0.6 + Math.random() * 1.8,
    tw: Math.random() * 6.28,
    vx: 0, life: 1,
  };
}

/** 背景名に合わせて雰囲気を切り替える */
export function setMode(name) {
  const p = PRESETS[name] || PRESETS.black;
  target = { sigilY: 0.35, ...p };
}

/** 刻印の覚醒：紋様が光って粒子が飛び散る */
export function awaken() {
  burst = 1;
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.15 + Math.random() * 0.5;
    const p = particles[i];
    p.x = 0.5; p.y = 0.45;
    p.vx = Math.cos(a) * sp; p.vy = -Math.sin(a) * sp;
    p.life = 0;
  }
}

const lerp = (a, b, k) => a + (b - a) * k;

let last = 0;
function loop(now = performance.now()) {
  if (document.hidden) { running = false; return; }
  running = true;
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  step(dt, now / 1000);
  requestAnimationFrame(loop);
}

function step(dt, t) {
  const k = Math.min(1, dt * 1.2);
  cur.fogA = lerp(cur.fogA, target.fogA, k);
  cur.partN = lerp(cur.partN, target.partN, k);
  cur.sigil = lerp(cur.sigil, target.sigil, k);
  cur.sigilY = lerp(cur.sigilY ?? 0.35, target.sigilY ?? 0.35, k);
  for (let i = 0; i < 3; i++) {
    cur.fog[i] = lerp(cur.fog[i], target.fog[i], k);
    cur.part[i] = lerp(cur.part[i], target.part[i], k);
  }
  burst = Math.max(0, burst - dt * 0.4);

  cx.clearRect(0, 0, W, H);
  const fogRGB = cur.fog.map(Math.round).join(',');

  // 霧
  if (cur.fogA > 0.005) {
    for (const b of blobs) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -0.3 || b.x > 1.3) b.vx *= -1;
      if (b.y < 0 || b.y > 1.2) b.vy *= -1;
      const x = b.x * W, y = b.y * H, r = b.r * Math.max(W, H);
      const a = cur.fogA * (0.65 + 0.35 * Math.sin(t * 0.3 + b.ph));
      const g = cx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${fogRGB},${a.toFixed(3)})`);
      g.addColorStop(1, `rgba(${fogRGB},0)`);
      cx.fillStyle = g;
      cx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  // 紋様
  const sig = Math.max(cur.sigil, burst);
  if (sig > 0.01) {
    const R = Math.min(W, H) * (0.36 + burst * 0.25);
    drawSigil(W / 2, H * (burst > 0.01 ? 0.45 : cur.sigilY), R, t, sig, burst);
  }

  // 粒子（火の粉・塵）
  const n = Math.round(cur.partN);
  const partRGB = cur.part.map(Math.round).join(',');
  cx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < MAX_PART; i++) {
    const p = particles[i];
    if (p.life < 1) { // 覚醒で飛び散った粒
      p.life += dt * 0.6;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.98; p.vy *= 0.98;
      if (p.life >= 1) Object.assign(p, newParticle(true));
    } else if (i < n) {
      p.y -= p.vy * dt * 0.5;
      p.x += Math.sin(t * 0.7 + p.sway) * 0.0006;
      if (p.y < -0.05) Object.assign(p, newParticle(false));
    } else continue;
    const a = (p.life < 1 ? 1 - p.life : 0.35 + 0.35 * Math.sin(t * 2 + p.tw));
    cx.fillStyle = `rgba(${partRGB},${a.toFixed(3)})`;
    cx.beginPath();
    cx.arc(p.x * W, p.y * H, p.r, 0, 6.283);
    cx.fill();
  }
  cx.globalCompositeOperation = 'source-over';
}

function drawSigil(x, y, R, t, alpha, b) {
  const pulse = 0.55 + 0.45 * Math.sin(t * 1.6);
  cx.save();
  cx.translate(x, y);
  cx.globalAlpha = Math.min(1, alpha * (0.28 + 0.32 * pulse) + b * 0.6);
  const col = b > 0.05 ? '255,200,120' : '225,40,75';
  cx.strokeStyle = `rgb(${col})`;
  cx.shadowColor = `rgba(${col},0.9)`;
  cx.shadowBlur = 10 + 10 * pulse + b * 20;
  cx.lineWidth = 1.3;

  const circle = (r) => { cx.beginPath(); cx.arc(0, 0, r, 0, 6.283); cx.stroke(); };
  circle(R);
  circle(R * 0.86);
  circle(R * 0.42);

  // 外側の目盛りと文字
  cx.save();
  cx.rotate(t * 0.04);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * 6.283;
    const r2 = R * (i % 4 === 0 ? 0.92 : 0.89);
    cx.beginPath();
    cx.moveTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86);
    cx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    cx.stroke();
  }
  const s = R * 0.07;
  runes.forEach((strokes, i) => {
    const a = (i / runes.length) * 6.283;
    cx.save();
    cx.translate(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95);
    cx.rotate(a + Math.PI / 2);
    cx.beginPath();
    for (const [x1, y1, x2, y2] of strokes) {
      cx.moveTo(x1 * s * 2, y1 * s * 2);
      cx.lineTo(x2 * s * 2, y2 * s * 2);
    }
    cx.stroke();
    cx.restore();
  });
  cx.restore();

  // 内側の六芒星と四角
  cx.save();
  cx.rotate(-t * 0.09);
  for (let k = 0; k < 2; k++) {
    cx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 6.283 + k * Math.PI - Math.PI / 2;
      const px = Math.cos(a) * R * 0.84, py = Math.sin(a) * R * 0.84;
      i ? cx.lineTo(px, py) : cx.moveTo(px, py);
    }
    cx.closePath();
    cx.stroke();
  }
  cx.rotate(t * 0.2);
  cx.strokeRect(-R * 0.3, -R * 0.3, R * 0.6, R * 0.6);
  cx.restore();

  // 中心の眼
  cx.beginPath();
  cx.ellipse(0, 0, R * 0.16, R * 0.07 * (0.6 + 0.4 * pulse), 0, 0, 6.283);
  cx.stroke();
  cx.beginPath();
  cx.arc(0, 0, R * 0.035, 0, 6.283);
  cx.fillStyle = `rgb(${col})`;
  cx.fill();
  cx.restore();
}
