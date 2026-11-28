// 効果音とBGMを、ブラウザの音声合成（Web Audio API）で作る。音のファイルは使わない。
// iPhoneでは最初のタップのあとにしか音が出せないので、unlock() をタップ時に呼ぶ。

let ctx = null;
let master, bgmBus, seBus, noiseBuf, delayIn;
const vol = { bgm: 0.6, se: 0.8, mute: false };
let bgmName = 'stop';
let bgmNodes = null;
let pendingBgm = null;

export function isReady() {
  return !!ctx;
}

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    bgmBus = ctx.createGain();
    seBus = ctx.createGain();
    bgmBus.connect(master);
    seBus.connect(master);
    noiseBuf = makeNoise();
    // 余韻用のディレイ（やまびこ）
    delayIn = ctx.createGain();
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.26;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    delayIn.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(seBus);
    // iPhone用：無音を一度鳴らして音声を有効にする
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, 1, 22050);
    src.connect(ctx.destination);
    src.start(0);
    applyVolume();
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else ctx.resume();
    });
  }
  if (ctx.state === 'suspended') ctx.resume();
  if (pendingBgm) {
    const n = pendingBgm;
    pendingBgm = null;
    bgm(n);
  }
}

export function setVolume({ bgm: b, se: s, mute }) {
  vol.bgm = b / 100;
  vol.se = s / 100;
  vol.mute = !!mute;
  applyVolume();
}

function applyVolume() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(vol.mute ? 0 : 1, t, 0.05);
  bgmBus.gain.setTargetAtTime(vol.bgm * 0.9, t, 0.05);
  seBus.gain.setTargetAtTime(vol.se, t, 0.05);
}

function makeNoise() {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// ----- 小さな部品 -----
function osc(type, freq, t) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  return o;
}
function gain(v = 0) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}
function noise(t, dur) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.start(t, Math.random());
  s.stop(t + dur);
  return s;
}
function filter(type, freq, q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}
/** 音量の山：a秒で peak まで上げ、d秒で消える */
function env(g, t, a, peak, d) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(type, freq, t, a, peak, d, out = seBus) {
  const o = osc(type, freq, t);
  const g = gain();
  env(g, t, a, peak, d);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + a + d + 0.05);
  return o;
}

// ----- 効果音 -----
const SE = {
  // 文字送り
  type(t) {
    tone('triangle', 1500 + Math.random() * 250, t, 0.002, 0.035, 0.03);
  },
  // 選択・決定
  select(t) {
    tone('sine', 660, t, 0.005, 0.16, 0.12);
    tone('sine', 990, t + 0.06, 0.005, 0.12, 0.18);
  },
  // 正解・不正解
  correct(t) {
    tone('sine', 880, t, 0.005, 0.18, 0.15);
    tone('sine', 1318.5, t + 0.09, 0.005, 0.16, 0.35);
  },
  wrong(t) {
    const o = osc('square', 190, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.3);
    const f = filter('lowpass', 900);
    const g = gain();
    env(g, t, 0.01, 0.1, 0.32);
    o.connect(f).connect(g).connect(seBus);
    o.start(t);
    o.stop(t + 0.4);
  },
  // 紙をめくる・噛むような音
  rustle(t) {
    for (let i = 0; i < 5; i++) {
      const tt = t + i * 0.13 + Math.random() * 0.05;
      const n = noise(tt, 0.12);
      const f = filter('bandpass', 2500 + Math.random() * 2000, 1.2);
      const g = gain();
      env(g, tt, 0.01, 0.22, 0.08);
      n.connect(f).connect(g).connect(seBus);
    }
  },
  // 虚喰いの出現
  ghoul(t) {
    const n = noise(t, 2.2);
    const bp = filter('bandpass', 900, 2.5);
    bp.frequency.setValueAtTime(900, t);
    bp.frequency.exponentialRampToValueAtTime(110, t + 1.9);
    const g = gain();
    env(g, t, 0.35, 0.55, 1.7);
    n.connect(bp).connect(g).connect(seBus);

    const o1 = osc('sawtooth', 190, t);
    o1.frequency.exponentialRampToValueAtTime(36, t + 2);
    const o2 = osc('sawtooth', 197, t);
    o2.frequency.exponentialRampToValueAtTime(38, t + 2);
    const lp = filter('lowpass', 700, 4);
    const g2 = gain();
    env(g2, t, 0.25, 0.28, 1.8);
    o1.connect(lp);
    o2.connect(lp);
    lp.connect(g2).connect(seBus);
    o1.start(t); o2.start(t);
    o1.stop(t + 2.2); o2.stop(t + 2.2);

    // ささやき
    const w = noise(t + 0.3, 1.6);
    const hp = filter('highpass', 3200);
    const g3 = gain();
    env(g3, t + 0.3, 0.4, 0.08, 1.1);
    const trem = osc('sine', 9, t);
    const tg = gain(0.06);
    trem.connect(tg).connect(g3.gain);
    trem.start(t); trem.stop(t + 2);
    w.connect(hp).connect(g3).connect(seBus);
  },
  // 刻印の覚醒
  awaken(t) {
    const o = osc('sine', 110, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 1.2);
    const g = gain();
    env(g, t, 0.6, 0.22, 0.7);
    o.connect(g).connect(seBus);
    o.start(t); o.stop(t + 1.4);

    const n = noise(t, 1.4);
    const hp = filter('highpass', 600);
    hp.frequency.exponentialRampToValueAtTime(6000, t + 1.3);
    const gn = gain();
    env(gn, t, 1.0, 0.14, 0.4);
    n.connect(hp).connect(gn).connect(seBus);

    [523.25, 659.25, 783.99, 1046.5, 1568].forEach((f, i) => {
      const tt = t + 1.15 + i * 0.03;
      const oo = osc('sine', f, tt);
      const gg = gain();
      env(gg, tt, 0.01, 0.12, 2.8);
      oo.connect(gg);
      gg.connect(seBus);
      gg.connect(delayIn);
      oo.start(tt); oo.stop(tt + 3);
    });
    tone('sine', 55, t + 1.15, 0.01, 0.5, 1.6);
  },
  // 死亡
  death(t) {
    const o = osc('sine', 80, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 2.5);
    const g = gain();
    env(g, t, 0.01, 0.7, 2.5);
    o.connect(g).connect(seBus);
    o.start(t); o.stop(t + 2.7);

    const n = noise(t, 1.8);
    const lp = filter('lowpass', 500);
    const gn = gain();
    env(gn, t, 0.01, 0.5, 1.6);
    n.connect(lp).connect(gn).connect(seBus);

    [233.1, 246.9, 349.2].forEach((f) => {
      const tt = t + 0.6;
      const oo = osc('sawtooth', f, tt);
      const lp2 = filter('lowpass', 800);
      const gg = gain();
      env(gg, tt, 0.4, 0.06, 3.2);
      oo.connect(lp2).connect(gg);
      gg.connect(seBus);
      gg.connect(delayIn);
      oo.start(tt); oo.stop(tt + 3.8);
    });
  },
  // 心臓の音
  heartbeat(t) {
    [0, 0.28].forEach((d, i) => {
      const tt = t + d;
      const o = osc('sine', 62, tt);
      o.frequency.exponentialRampToValueAtTime(40, tt + 0.18);
      const g = gain();
      env(g, tt, 0.01, i === 0 ? 0.8 : 0.55, 0.2);
      o.connect(g).connect(seBus);
      o.start(tt); o.stop(tt + 0.3);
    });
  },
  // 衝撃
  impact(t) {
    const n = noise(t, 0.5);
    const lp = filter('lowpass', 1200);
    lp.frequency.exponentialRampToValueAtTime(150, t + 0.4);
    const g = gain();
    env(g, t, 0.005, 0.7, 0.4);
    n.connect(lp).connect(g).connect(seBus);
    tone('sine', 70, t, 0.005, 0.8, 0.45);
  },
  // 看破：弱点を見抜かれる、鋭い金属音
  kanpa(t) {
    [1760, 1864.7].forEach((f) => {
      const o = osc('square', f, t);
      const bp = filter('bandpass', f, 8);
      const g = gain();
      env(g, t, 0.002, 0.18, 0.9);
      o.connect(bp).connect(g);
      g.connect(seBus);
      g.connect(delayIn);
      o.start(t); o.stop(t + 1);
    });
    const o2 = osc('sawtooth', 110, t);
    o2.frequency.exponentialRampToValueAtTime(55, t + 0.6);
    const lp = filter('lowpass', 500);
    const g2 = gain();
    env(g2, t, 0.01, 0.25, 0.6);
    o2.connect(lp).connect(g2).connect(seBus);
    o2.start(t); o2.stop(t + 0.7);
  },
  // 刻印Lvアップ：上がっていく鐘の音
  levelup(t) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const tt = t + i * 0.09;
      const o = osc('sine', f, tt);
      const g = gain();
      env(g, tt, 0.005, 0.16, 0.9);
      o.connect(g);
      g.connect(seBus);
      g.connect(delayIn);
      o.start(tt); o.stop(tt + 1);
    });
    const n = noise(t, 0.6);
    const hp = filter('highpass', 4000);
    const gn = gain();
    env(gn, t, 0.3, 0.05, 0.3);
    n.connect(hp).connect(gn).connect(seBus);
  },
  // 忘却：覚えていたはずの知識を喰われる。ひび割れ＋落ちていく低音＋ささやき
  forget(t) {
    // ひび割れ（細かいパキパキ音）
    for (let i = 0; i < 7; i++) {
      const tt = t + i * 0.035 + Math.random() * 0.02;
      const n = noise(tt, 0.05);
      const bp = filter('bandpass', 3000 + Math.random() * 4000, 3);
      const g = gain();
      env(g, tt, 0.001, 0.5, 0.04);
      n.connect(bp).connect(g).connect(seBus);
    }
    // 大きな割れる音
    const crack = noise(t + 0.28, 0.4);
    const hp = filter('highpass', 1800);
    const gc = gain();
    env(gc, t + 0.28, 0.002, 0.7, 0.35);
    crack.connect(hp).connect(gc);
    gc.connect(seBus);
    gc.connect(delayIn);
    // 落ちていく不協和音
    [146.8, 155.6, 220].forEach((f) => {
      const tt = t + 0.28;
      const o = osc('sawtooth', f, tt);
      o.frequency.exponentialRampToValueAtTime(f / 4, tt + 2.2);
      const lp = filter('lowpass', 1200);
      lp.frequency.exponentialRampToValueAtTime(200, tt + 2.2);
      const g = gain();
      env(g, tt, 0.05, 0.12, 2.2);
      o.connect(lp).connect(g).connect(seBus);
      o.start(tt); o.stop(tt + 2.4);
    });
    // 低い衝撃
    tone('sine', 55, t + 0.28, 0.005, 0.8, 1.2);
    // ささやき
    const w = noise(t + 0.6, 1.8);
    const wh = filter('bandpass', 2500, 1.5);
    const gw = gain();
    env(gw, t + 0.6, 0.5, 0.09, 1.2);
    const trem = osc('sine', 7, t);
    const tg = gain(0.07);
    trem.connect(tg).connect(gw.gain);
    trem.start(t + 0.6); trem.stop(t + 2.6);
    w.connect(wh).connect(gw).connect(seBus);
  },
  // 結界（セーブ地点）
  barrier(t) {
    [392, 587.3, 784].forEach((f, i) => {
      const tt = t + i * 0.12;
      const o = osc('sine', f, tt);
      const g = gain();
      env(g, tt, 0.01, 0.13, 1.4);
      o.connect(g);
      g.connect(seBus);
      g.connect(delayIn);
      o.start(tt); o.stop(tt + 1.5);
    });
  },
};

export const SE_NAMES = Object.keys(SE);

let lastType = 0;
export function se(name) {
  if (!ctx || vol.mute) return;
  const fn = SE[name];
  if (!fn) {
    console.warn('知らない効果音です:', name);
    return;
  }
  const t = ctx.currentTime + 0.01;
  if (name === 'type') {
    if (t - lastType < 0.045) return; // 鳴らしすぎない
    lastType = t;
  }
  fn(t);
}

// ----- BGM（低い持続音） -----
const BGM = {
  // 低いうなり：夜の校舎
  drone_low(out, t) {
    return drone(out, t, { base: 55, detune: 1.007, cutoff: 260, wind: 0.05 });
  },
  // 緊張：鼓動のようなうねり
  tension(out, t) {
    const nodes = drone(out, t, { base: 49, detune: 1.012, cutoff: 340, wind: 0.07 });
    const p = osc('sine', 98, t);
    const pg = gain(0);
    const lfo = osc('sine', 1.4, t);
    const lg = gain(0.11);
    lfo.connect(lg).connect(pg.gain);
    p.connect(pg).connect(out);
    const hi = osc('sine', 1244, t);
    const hg = gain(0.006);
    const vib = osc('sine', 5, t);
    const vg = gain(8);
    vib.connect(vg).connect(hi.frequency);
    hi.connect(hg).connect(out);
    [p, lfo, hi, vib].forEach((o) => o.start(t));
    return nodes.concat([p, lfo, hi, vib]);
  },
  // 静けさ：夜明け、教官
  calm(out, t) {
    const list = [];
    [110, 164.81, 261.63, 329.63].forEach((f, i) => {
      const o = osc('sine', f, t);
      const g = gain(0.05 - i * 0.008);
      const lfo = osc('sine', 0.08 + i * 0.03, t);
      const lg = gain(0.02);
      lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(out);
      o.start(t); lfo.start(t);
      list.push(o, lfo);
    });
    const n = noise(t, 9999);
    const bp = filter('bandpass', 500, 0.6);
    const ng = gain(0.015);
    n.connect(bp).connect(ng).connect(out);
    list.push(n);
    return list;
  },
};

// ----- リズムのある曲のための、くり返しの予約（少し先の音を順に鳴らす） -----
// step(拍の番号, 鳴らす時刻) を、beat 秒ごとに呼ぶ。止めるときは返り値の stop()。
function sequence(t, beat, step) {
  let n = 0;
  let next = t + 0.1;
  const tick = () => {
    if (!ctx) return;
    while (next < ctx.currentTime + 0.35) {
      step(n, next);
      n++;
      next += beat;
    }
  };
  tick();
  const id = setInterval(tick, 90);
  return { stop() { clearInterval(id); } };
}
// 太鼓（低い音がすっと下がる）
function drum(out, t, f = 70, vol = 0.5, len = 0.5) {
  const o = osc('sine', f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.45, t + len * 0.8);
  const g = gain();
  env(g, t, 0.004, vol, len);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + len + 0.05);
}
// オルゴールのような、はじく音
function pluck(out, t, f, vol = 0.06, len = 1.6) {
  const o = osc('triangle', f, t);
  const g = gain();
  env(g, t, 0.005, vol, len);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + len + 0.05);
}
// 和音のうすい持続音（パッド）
function pad(out, t, freqs, vol = 0.035, cutoff = 900) {
  const lp = filter('lowpass', cutoff, 0.7);
  const g = gain(vol);
  lp.connect(g).connect(out);
  const list = [];
  freqs.forEach((f) => {
    [1, 1.004].forEach((d) => {
      const o = osc('sawtooth', f * d, t);
      o.connect(lp);
      o.start(t);
      list.push(o);
    });
  });
  return list;
}

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDIの音の番号 → 周波数

const BGM_SEQ = {
  // ボス戦：低いうなりに、太鼓のリズム（どん、どどん）
  boss(out, t) {
    const nodes = drone(out, t, { base: 41.2, detune: 1.01, cutoff: 300, wind: 0.06 });
    const beat = 60 / 96 / 2; // 96BPMの8分音符
    const pattern = [1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1];
    const s = sequence(t, beat, (n, tt) => {
      const k = n % 16;
      if (pattern[k]) drum(out, tt, k % 4 === 0 ? 62 : 78, k % 4 === 0 ? 0.55 : 0.32, 0.45);
      if (k === 0 && Math.floor(n / 16) % 2 === 1) tone('sawtooth', 82.4, tt, 0.05, 0.05, 1.2, out); // 低い金管のような音
    });
    return nodes.concat([s]);
  },
  // 最終決戦：太鼓と、ゆっくり開いていく和音、上で鳴る鐘
  final(out, t) {
    const nodes = drone(out, t, { base: 55, detune: 1.012, cutoff: 360, wind: 0.05 });
    const chords = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]]; // Am F G E
    const beat = 60 / 104 / 2;
    let padNodes = [];
    const s = sequence(t, beat, (n, tt) => {
      const k = n % 16;
      if (k === 0 || k === 6 || k === 8 || k === 11 || k === 14) drum(out, tt, k === 0 ? 58 : 74, k === 0 ? 0.6 : 0.35, 0.4);
      if (k === 0) {
        // 2小節ごとに和音を変える
        const ch = chords[Math.floor(n / 16) % chords.length];
        padNodes.forEach((o) => { try { o.stop(tt + 0.3); } catch (e) { /* 止め済み */ } });
        padNodes = pad(out, tt, ch.map((m) => NOTE(m - 12)), 0.028, 700 + (Math.floor(n / 16) % 8) * 120);
        pluck(out, tt, NOTE(ch[2] + 12), 0.05, 2.2);
      }
      if (k === 8) pluck(out, tt, NOTE(chords[Math.floor(n / 16) % chords.length][0] + 24), 0.035, 1.8);
    });
    const padStop = { stop(at) { padNodes.forEach((o) => { try { o.stop(at); } catch (e) { /* 止め済み */ } }); } };
    return nodes.concat([s, padStop]);
  },
  // エンディング：やさしい和音と、オルゴールのような旋律
  ending(out, t) {
    const list = pad(out, t, [NOTE(48), NOTE(55), NOTE(64), NOTE(67)], 0.03, 700);
    const scale = [60, 62, 64, 67, 69, 72, 74, 76]; // ハ長調の五音
    const beat = 60 / 72 / 2;
    const s = sequence(t, beat, (n, tt) => {
      if (n % 2 === 0 || Math.random() < 0.25) {
        const m = scale[(n * 3 + Math.floor(n / 8)) % scale.length];
        pluck(out, tt, NOTE(m + 12), 0.045, 2.4);
      }
    });
    return list.concat([s]);
  },
};
Object.assign(BGM, BGM_SEQ);

function drone(out, t, { base, detune, cutoff, wind }) {
  const o1 = osc('sawtooth', base, t);
  const o2 = osc('sawtooth', base * detune, t);
  const sub = osc('sine', base / 2, t);
  const lp = filter('lowpass', cutoff, 2);
  const lfo = osc('sine', 0.07, t);
  const lg = gain(cutoff * 0.45);
  lfo.connect(lg).connect(lp.frequency);
  const g = gain(0.22);
  const sg = gain(0.3);
  o1.connect(lp);
  o2.connect(lp);
  lp.connect(g).connect(out);
  sub.connect(sg).connect(out);
  // 風のような音
  const n = noise(t, 9999);
  const bp = filter('bandpass', 420, 0.7);
  const ng = gain(wind);
  const nl = osc('sine', 0.05, t);
  const nlg = gain(wind * 0.8);
  nl.connect(nlg).connect(ng.gain);
  n.connect(bp).connect(ng).connect(out);
  [o1, o2, sub, lfo, nl].forEach((o) => o.start(t));
  return [o1, o2, sub, lfo, nl, n];
}

export const BGM_NAMES = Object.keys(BGM).concat(['stop']);

export function bgm(name) {
  if (!name) return;
  if (!ctx) {
    pendingBgm = name;
    return;
  }
  if (name === bgmName && bgmNodes) return;
  if (name !== 'stop' && !BGM[name]) {
    console.warn('知らないBGMです:', name);
    return;
  }
  const t = ctx.currentTime;
  // 今の曲をゆっくり消す
  if (bgmNodes) {
    const { out, nodes } = bgmNodes;
    out.gain.cancelScheduledValues(t);
    out.gain.setValueAtTime(out.gain.value, t);
    out.gain.linearRampToValueAtTime(0, t + 1.5);
    nodes.forEach((n) => { try { n.stop(t + 1.6); } catch (e) { /* 止め済み */ } });
    setTimeout(() => out.disconnect(), 1800);
    bgmNodes = null;
  }
  bgmName = name;
  if (name === 'stop') return;
  const out = gain(0);
  out.connect(bgmBus);
  out.gain.linearRampToValueAtTime(1, t + 2.5);
  const nodes = BGM[name](out, t);
  bgmNodes = { out, nodes };
}

export function currentBgm() {
  return bgmName;
}
