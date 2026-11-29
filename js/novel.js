// ノベルの進行：物語の命令を順に実行し、文章・選択肢・結界・死亡などを動かす。
import { S, system, markRead, deepCopy, SYSTEMS, fillNames } from './state.js';
import * as sc from './scenario.js';
import * as sound from './sound.js';
import * as effects from './effects.js';
import * as quiz from './quiz.js';
import * as dead from './dead.js';
import * as battle from './battle.js';
import * as training from './training.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import * as exam from './exam.js';
import * as profile from './profile.js';
import * as portrait from './portrait.js';
import * as save from './save.js';
import * as titles from './titles.js';
import { charDelay } from './settings.js';
import { $, showScreen, sleep, anyOverlayOpen, openOverlay, toast, escapeHtml, armAfter } from './ui.js';

let token = 0;        // 進行中の物語の番号（ロードやタイトルに戻ると変わり、古い進行は止まる）
let waiter = null;    // 文章を読んでいる途中のとき、タップで呼ぶ処理
let skip = false;
let backlog = [];
let toTitle = () => {};

const el = {};

export function init({ onTitle }) {
  toTitle = onTitle;
  el.name = $('#msg-name');
  el.text = $('#msg-text');
  el.next = $('#msg-next');
  el.box = $('#msgbox');
  el.choices = $('#choices');
  el.notice = $('#notice');
  el.skip = $('#btn-skip');

  // 画面のどこをタップしても先へ進む（ボタンの上は除く）
  $('#screen-novel').addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    if (anyOverlayOpen()) return;
    if (waiter) waiter.tap();
  });
  // PC用：Enter / スペースでも進む
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (!$('#screen-novel').classList.contains('active') || anyOverlayOpen()) return;
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
    e.preventDefault();
    if (waiter) waiter.tap();
  });
  el.skip.addEventListener('click', () => {
    sound.se('select');
    setSkip(!skip);
    if (skip && waiter && waiter.isRead) waiter.tap();
    else if (skip && waiter && !waiter.isRead) {
      setSkip(false);
      toast('まだ読んでいない文章です');
    }
  });
}

// ----- はじめる・やめる -----

export function startNew() {
  const g = S.game;
  g.pos = { scene: sc.data.first, index: 0 };
  g.view = { bg: 'black', bgm: 'stop' };
  begin();
}

/** ロードしたあと、保存された位置から再開する */
export function resume() {
  begin();
}

function begin() {
  stop();
  backlog = [];
  const g = S.game;
  effects.setBg(g.view.bg, true);
  sound.bgm(g.view.bgm);
  el.name.textContent = '';
  el.text.textContent = '';
  el.next.classList.remove('show');
  el.box.classList.remove('hidden');
  portrait.hide();
  speedRate = 1;
  showScreen('novel');
  const my = token;
  run(my).catch((e) => {
    console.error(e);
    toast('エラーが起きました：' + e.message);
  });
}

export function stop() {
  token++;
  if (waiter && waiter.cancel) waiter.cancel();
  waiter = null;
  setSkip(false);
  el.choices.innerHTML = '';
}

function exitToTitle() {
  stop();
  toTitle();
}

function setSkip(on) {
  skip = on;
  el.skip.classList.toggle('on', on);
}

// ----- 進行 -----

let speedRate = 1; // @speed slow のとき大きくなる

const AUTO_AFTER = ['save', 'chapter', 'choice', 'battle', 'quiz', 'exam', 'train', 'ending'];

async function run(my) {
  const g = S.game;
  while (my === token) {
    const scene = sc.data.scenes[g.pos.scene];
    if (!scene) {
      await showText({ speaker: '', text: `（場面「${g.pos.scene}」が見つかりません）`, system: true }, my);
      return exitToTitle();
    }
    if (g.pos.index >= scene.cmds.length) {
      if (scene.next) { g.pos = { scene: scene.next, index: 0 }; continue; }
      await showText({ speaker: '', text: '（物語はここまでです）', system: true }, my);
      return exitToTitle();
    }
    const c = scene.cmds[g.pos.index];
    const res = await exec(c, g, my);
    if (my !== token || res === 'stop') return;
    if (res && res.goto) {
      const ok = await jump(res.goto, my);
      if (!ok) return;
    } else {
      g.pos.index++;
    }
    // 自動記録：結界・章の始まり・選択・戦闘・謎解きのあとに、進み具合を残す
    if (AUTO_AFTER.includes(c.type)) save.writeAuto();
  }
}

async function jump(target, my) {
  const g = S.game;
  if (sc.data.scenes[target]) {
    g.pos = { scene: target, index: 0 };
    return true;
  }
  if (dead.has(target)) {
    await doDead(target, my);
    return false;
  }
  await showText({ speaker: '', text: `（飛び先「${target}」がありません）`, system: true }, my);
  exitToTitle();
  return false;
}

async function exec(c, g, my) {
  switch (c.type) {
    case 'text':
      await showText(c, my);
      return;
    case 'bg':
      effects.setBg(c.arg);
      g.view.bg = c.arg;
      if (!skip) await sleep(350);
      return;
    case 'bgm':
      sound.bgm(c.arg);
      g.view.bgm = c.arg;
      return;
    case 'se':
      sound.se(c.arg);
      return;
    case 'fx':
      effects.fx(c.arg);
      if (c.arg === 'kokuin' && !skip) await sleep(700);
      return;
    case 'wait':
      if (!skip) await sleep(Number(c.arg) || 0);
      return;
    case 'flag':
      applyOps(c.ops);
      return;
    case 'if':
      if (evalCond(c.cond)) return { goto: c.target };
      return;
    case 'jump':
      return { goto: c.arg };
    case 'choice': {
      const opt = await showChoice(c, my);
      if (!opt) return 'stop';
      applyOps(opt.ops);
      return { goto: opt.target };
    }
    case 'save':
      setBarrier(c.arg);
      return;
    case 'dead':
      await doDead(c.arg, my);
      return 'stop';
    case 'quiz': {
      setSkip(false);
      // 物語の謎解きに使う問題も、本編には確認済みのものだけを出す。未確認なら解けたことにして進む
      const q = Q.bank.byId[c.name];
      if (q && !q.checked) {
        await showText({ speaker: '', text: '（この問題はまだ確認されていないため、解けたことにして進みます）', system: true }, my);
        return c.ok ? { goto: c.ok } : undefined;
      }
      el.box.classList.add('hidden');
      const result = await quiz.run(c.name);
      el.box.classList.remove('hidden');
      if (my !== token) return 'stop';
      if (c.ok && result === true) return { goto: c.ok };
      if (c.ng && result === false) return { goto: c.ng };
      return;
    }
    case 'battle': {
      setSkip(false);
      if (!battle.has(c.name)) {
        await showText({ speaker: '', text: `（敵「${c.name}」がいないため、戦闘は省略されました）`, system: true }, my);
        return;
      }
      const result = await battle.run(c.name);
      if (my !== token) return 'stop';
      // 物語の画面に戻す
      showScreen('novel');
      effects.setBg(g.view.bg, true);
      sound.bgm(g.view.bgm);
      if (result === 'skip') {
        await showText({ speaker: '', text: '（確認済みの問題がないため、戦闘は省略されました）', system: true }, my);
        return c.win ? { goto: c.win } : undefined;
      }
      if (result === 'win') return c.win ? { goto: c.win } : undefined;
      if (c.lose) return { goto: c.lose };
      const e = battle.get(c.name);
      await doDead(e.deadId || 'dead_battle', my);
      return 'stop';
    }
    case 'exam': {
      setSkip(false);
      el.box.classList.add('hidden');
      const r = await exam.run(c.part, c.count, c.pass);
      el.box.classList.remove('hidden');
      if (my !== token) return 'stop';
      g.flags['試験点'] = r.score;
      if (r.skipped) {
        await showText({ speaker: '', text: '（確認済みの問題がないため、試験は省略されました）', system: true }, my);
      }
      return { goto: r.passed ? c.ok : c.ng };
    }
    case 'train': {
      // 物語の途中で修行へ。終わったら次の行から続ける（自動では保存しない）
      setSkip(false);
      await new Promise((res) => training.open({ onExit: res }));
      if (my !== token) return 'stop';
      showScreen('novel');
      effects.setBg(g.view.bg, true);
      sound.bgm(g.view.bgm);
      toast('修行の成果は、セーブすると記録されます');
      return;
    }
    case 'chapter': {
      // 「第一部「契約」\n第1章「刻印院」」なら、セーブ枠などに出す章の名前は最後の行の「第1章」
      const lines = c.arg.split('\\n');
      g.chapter = lines[lines.length - 1].replace(/[「（].*$/, '').trim() || c.arg;
      await showChapter(fill(lines.join('\n')), my);
      return;
    }
    case 'speed':
      // 文字の出る速さ。slow で大事な場面をゆっくり見せる（normal でもどる）
      speedRate = c.arg === 'slow' ? 2.6 : 1;
      return;
    case 'ending': {
      // エンディングを見たことを記録する（全セーブ共通）
      g.endingsSeen ||= [];
      if (!g.endingsSeen.includes(c.arg)) g.endingsSeen.push(c.arg);
      // 「クリア」になる結末なら、1周クリア（2周目を始めるときに名前を付け直せる）
      if (dead.endingInfo(c.arg)?.clear) {
        g.seasonsCleared = Math.max(g.seasonsCleared || 0, g.season || 1);
        // 忘却の呪いが0のままレテに勝った（称号「忘却を知らぬ者」）
        if (!(g.curses || []).length) profile.get().cleanClear = true;
      }
      profile.save();
      titles.check(g);
      break;
    }
    case 'end': {
      const next = await showEnd(c.arg || '（つづく）', c.next, my, c.label);
      if (next) return { goto: next };
      return 'stop';
    }
    default:
      console.warn('実行できない命令:', c);
  }
}

// ----- 文章 -----

/** {主人公} {ライバル} {主人公の苗字} {特異} {弱点} などを置き換える（{弱点}＝いまいちばんLvが低い系統） */
export function fill(s) {
  const g = S.game;
  return fillNames(s, g)
    .replaceAll('{特異}', g.tokui ? SYSTEMS[g.tokui].name : '？？？')
    .replaceAll('{弱点}', SYSTEMS[growth.weakest(g)].name)
    .replaceAll('{基礎力}', String(growth.baseLevel(g)))
    // そのほかの {名前} は、同じ名前のフラグの値（例：{試験点}）や、系統のLv（例：{言霊術Lv}）、{呪い}
    .replace(/\{([^{}\s]+)\}/g, (m, k) => (k in g.flags || /Lv$/.test(k) || k === '呪い' || k === '正答率' ? String(flagValue(k)) : m));
}

function showText(c, my) {
  const g = S.game;
  const key = `${g.pos.scene}#${g.pos.index}`;
  const name = fill(c.speaker);
  const text = fill(c.text);
  const isRead = system.read.has(key);

  g.lastText = text;
  backlog.push({ name, text });
  if (backlog.length > 300) backlog.shift();

  if (skip && !isRead) {
    setSkip(false);
    toast('未読の文章で止まりました');
  }

  portrait.show(c.speaker, c.text, c.face); // 話している人物の絵と表情（data/characters.json）
  el.name.textContent = name;
  el.text.className = 'msg-text' + (c.system ? ' system' : name ? '' : ' narr');
  el.text.textContent = '';
  el.next.classList.remove('show');

  return new Promise((resolve) => {
    const chars = Array.from(text);
    let i = 0;
    let done = false;
    let timer = null;

    const finish = () => {
      clearTimeout(timer);
      el.text.textContent = text;
      done = true;
      el.next.classList.add('show');
      markRead(key);
      w.isRead = true;
      if (skip) timer = setTimeout(advance, 70);
    };
    const advance = () => {
      clearTimeout(timer);
      if (waiter === w) waiter = null;
      el.next.classList.remove('show');
      resolve();
    };
    const tick = () => {
      if (my !== token) return;
      const ch = chars[i++];
      el.text.textContent += ch;
      if (!/[\s、。…！？「」『』（）]/.test(ch)) sound.se('type');
      if (i >= chars.length) return finish();
      let d = charDelay() * speedRate;
      if ('。！？'.includes(ch)) d *= 6;
      else if ('、…―'.includes(ch)) d *= 2.5;
      timer = setTimeout(tick, d);
    };
    const w = {
      isRead,
      tap() { if (!done) finish(); else advance(); },
      cancel() { clearTimeout(timer); },
    };
    waiter = w;
    if (skip || charDelay() === 0 || chars.length === 0) finish();
    else timer = setTimeout(tick, 40);
  });
}

// ----- 選択肢 -----

function showChoice(c, my) {
  setSkip(false);
  const opts = c.options.filter((o) => !o.cond || evalCond(o.cond));
  return new Promise((resolve) => {
    el.choices.innerHTML = '';
    el.choices.style.bottom = (el.box.offsetHeight + 40) + 'px';
    // 文章送りの連打で、出たばかりの選択肢を押してしまわないようにする
    const ready = armAfter(700);
    opts.forEach((o) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = fill(o.label);
      b.addEventListener('click', () => {
        if (my !== token || !ready()) return;
        sound.se('select');
        el.choices.innerHTML = '';
        backlog.push({ name: '', text: '▶ ' + fill(o.label), choice: true });
        resolve(o);
      });
      el.choices.appendChild(b);
    });
    if (!opts.length) resolve(null);
  });
}

// ----- フラグと条件 -----

function applyOps(ops) {
  const f = S.game.flags;
  for (const { name, op, value } of ops) {
    if (op === '+') f[name] = (Number(f[name]) || 0) + Number(value);
    else if (op === '-') f[name] = (Number(f[name]) || 0) - Number(value);
    else f[name] = value;
  }
}

/**
 * 条件で使える値。フラグのほかに、
 * 特異（系統の名前）、基礎力（いちばん低いLv）、詠唱術Lv・演算術Lv・錬成術Lv・記録術Lv・言霊術Lv、呪い（数）。
 */
function flagValue(name) {
  const g = S.game;
  if (name === '特異') return g.tokui ? SYSTEMS[g.tokui].name : '';
  if (name === '基礎力') return growth.baseLevel(g);
  if (name === '呪い') return (g.curses || []).length;
  // 特異差：特異系統のLv − 基礎力（いちばん低いLv）。闇堕ちの判定に使う
  if (name === '特異差') return g.tokui ? g.stats[g.tokui].lv - growth.baseLevel(g) : 0;
  // 正答率：これまでに答えたすべての問題の正解の割合（％、整数）。エンディングの判定に使う
  if (name === '正答率') {
    let ok = 0, all = 0;
    for (const h of Object.values(g.history || {})) { ok += h.ok || 0; all += (h.ok || 0) + (h.ng || 0); }
    return all ? Math.floor((ok * 100) / all) : 0;
  }
  // 相棒最大：選んだ相棒の信頼度（フラグ「レイ」「カナメ」「シオリ」）が、3人の中でいちばん高ければ 1
  if (name === '相棒最大') {
    const p = g.flags['相棒'];
    if (!p) return 0;
    const v = (k) => Number(g.flags[k]) || 0;
    return ['レイ', 'カナメ', 'シオリ'].every((k) => v(p) >= v(k)) ? 1 : 0;
  }
  for (const k of Object.keys(SYSTEMS)) {
    if (name === SYSTEMS[k].name + 'Lv' || name === SYSTEMS[k].subject + 'Lv') return g.stats[k].lv;
  }
  return g.flags[name] ?? 0;
}

/** 「勇気>=2」「特異==詠唱術」「!逃げた」「A>=1 && B==0」などを判定する */
export function evalCond(cond) {
  return cond.split(/\s*(?:&&|かつ|\band\b)\s*/).every((part) => {
    part = part.trim();
    let neg = false;
    if (part.startsWith('!') || part.startsWith('！')) { neg = true; part = part.slice(1); }
    const m = part.match(/^(.+?)\s*(>=|<=|==|!=|=|>|<|≧|≦)\s*(.+)$/);
    let r;
    if (!m) {
      const v = flagValue(part);
      r = !!v && v !== '0';
    } else {
      const a = flagValue(m[1].trim());
      const bRaw = m[3].trim();
      const num = sc.isNum(a) && sc.isNum(bRaw);
      const A = num ? Number(a) : String(a);
      const B = num ? Number(bRaw) : bRaw;
      switch (m[2]) {
        case '>=': case '≧': r = num && A >= B; break;
        case '<=': case '≦': r = num && A <= B; break;
        case '>': r = num && A > B; break;
        case '<': r = num && A < B; break;
        case '!=': r = A !== B; break;
        default: r = A === B;
      }
    }
    return neg ? !r : r;
  });
}

// ----- 結界（やり直し地点） -----

function setBarrier(name) {
  const g = S.game;
  g.barrier = {
    id: `${g.pos.scene}#${g.pos.index}`,
    name,
    pos: { scene: g.pos.scene, index: g.pos.index + 1 },
    flags: deepCopy(g.flags),
    tokui: g.tokui,
    view: deepCopy(g.view),
  };
  sound.se('barrier');
  showNotice(`◆ 結界：${name} ◆`, '死んでもここからやり直せます');
}

function showNotice(main, sub) {
  el.notice.innerHTML = escapeHtml(main) + (sub ? `<small>${escapeHtml(sub)}</small>` : '');
  el.notice.classList.remove('show');
  void el.notice.offsetWidth;
  el.notice.classList.add('show');
}

// ----- 死亡 -----

async function doDead(id, my) {
  const g = S.game;
  setSkip(false);
  waiter = null;
  g.deathBook[id] = (g.deathBook[id] || 0) + 1;
  profile.save();
  titles.check(g);
  const at = g.barrier ? g.barrier.id : 'start';
  g.deathCountAt[at] = (g.deathCountAt[at] || 0) + 1;
  sound.bgm('stop');
  sound.se('death');
  effects.setBg('black');
  const choice = await dead.show(id, { deaths: g.deathCountAt[at] });
  if (my !== token) return;
  if (choice === 'retry') retryFromBarrier();
  else if (choice === 'train') {
    // 救済：修行してから、結界からやり直す（経験値は残る）
    stop();
    training.open({ onExit: () => retryFromBarrier() });
  } else exitToTitle();
}

function retryFromBarrier() {
  const g = S.game;
  const b = g.barrier;
  if (b) {
    g.pos = deepCopy(b.pos);
    g.flags = deepCopy(b.flags);
    g.tokui = b.tokui;
    g.view = deepCopy(b.view);
  } else {
    g.pos = { scene: sc.data.first, index: 0 };
    g.flags = {};
    g.tokui = null;
    g.view = { bg: 'black', bgm: 'stop' };
  }
  // 経験値・死亡図鑑はそのまま残る
  begin();
}

// ----- 章の終わり -----

/**
 * 章の終わりの画面。next（次の章の最初の場面）があれば「次の章へ進む」を出し、
 * 押されたら next を返す。タイトルへ戻るときは null。
 */
function showEnd(text, next, my, label = null) {
  sound.bgm('stop');
  effects.setBg('black');
  $('#end-text').textContent = fill(text).replaceAll('\\n', '\n');
  const nextBtn = document.querySelector('[data-act="end-next"]');
  nextBtn.hidden = !next;
  nextBtn.textContent = label || '次の章へ進む';
  showScreen('end');
  return new Promise((resolve) => {
    const btn = document.querySelector('[data-act="end-title"]');
    const ready = armAfter(3000); // ボタンが見えるまでは押せない
    const done = () => { btn.onclick = null; nextBtn.onclick = null; sound.se('select'); };
    btn.onclick = () => {
      if (!ready()) return;
      done();
      resolve(null);
      if (my === token) exitToTitle();
    };
    nextBtn.onclick = () => {
      if (!ready()) return;
      done();
      showScreen('novel');
      resolve(next);
    };
  });
}

/** 章の始まり：章題を大きく出す */
async function showChapter(text, my) {
  const app = document.getElementById('app');
  const card = document.createElement('div');
  card.className = 'chapter-card';
  card.innerHTML = `<p>${escapeHtml(text)}</p>`;
  app.appendChild(card);
  sound.se('barrier');
  await sleep(skip ? 600 : 3200);
  card.classList.add('out');
  await sleep(600);
  card.remove();
}

// ----- ログ -----

export function openLog() {
  const list = $('#log-list');
  if (!backlog.length) {
    list.innerHTML = '<p class="log-empty">まだ何もありません</p>';
  } else {
    list.innerHTML = backlog.map((b) =>
      `<div class="log-item${b.name ? '' : ' narr'}">${b.name ? `<div class="log-name">${escapeHtml(b.name)}</div>` : ''}<div class="log-text">${escapeHtml(b.text)}</div></div>`,
    ).join('');
  }
  openOverlay('log');
  list.scrollTop = list.scrollHeight;
}
