// 修行モード：系統と単元を選んで問題を解き、刻印Lvを上げる。間違えた問題は「忘却の呪い」になる。
// 出すのは親が確認した（checked: true）問題だけ。
import { S, SYSTEMS, SYSTEM_KEYS, fullName } from './state.js';
import * as sound from './sound.js';
import * as portrait from './portrait.js';
import * as effects from './effects.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import * as answer from './answer.js';
import * as battle from './battle.js';
import { ask } from './quiz.js';
import * as daily from './daily.js';
import * as titles from './titles.js';
import * as mastery from './mastery.js';
import * as tests from './tests.js';
import { $, showScreen, openOverlay, closeOverlay, escapeHtml, toast, armAfter, dialog } from './ui.js';

let ctx = null; // { onExit, autosave } 修行に入ったときの情報
let count = null;
const view = () => $('#training-view');

/**
 * 修行を始める。
 * onExit：修行を終えたときに呼ぶ（タイトルへ／物語へ戻る）
 * autosave：1回の修行が終わるたびに呼ぶ保存処理（タイトルから入ったときだけ）
 */
export function open({ onExit, autosave = null }) {
  ctx = { onExit, autosave };
  count ??= growth.balance.training.counts[1] ?? 10;
  effects.setBg('title');
  sound.bgm('calm');
  showScreen('training');
  home();
}

function sysName(k) {
  return SYSTEMS[k].name;
}

function bindBack(fn) {
  const b = view().querySelector('[data-k="back"]');
  if (b) b.onclick = () => { sound.se('select'); fn(); };
}

// ----- 修行の入口：5系統のLvと呪い -----
function home() {
  const g = S.game;
  const base = growth.baseLevel(g);
  const rows = SYSTEM_KEYS.map((k) => {
    const st = g.stats[k];
    const need = growth.expToNext(st.lv);
    const pct = Math.min(100, Math.round((st.exp / need) * 100));
    const n = Q.filter({ subject: k }).length;
    return `<button class="tr-sys c-${k}" data-s="${k}" ${n ? '' : 'disabled'}>` +
      `<span class="tr-sys-name">${g.tokui === k ? '★' : ''}${sysName(k)}<small>${SYSTEMS[k].subject}</small></span>` +
      `<span class="tr-sys-lv">Lv <b>${st.lv}</b></span>` +
      `<span class="tr-bar"><i style="width:${pct}%"></i></span>` +
      `<span class="tr-sys-note">${n ? `${st.exp} / ${need}` : '問題の確認待ち'}</span></button>`;
  }).join('');
  const curses = cursedPool();
  titles.check(g);
  const ds = daily.status();
  const mu = mastery.masteredUnits(g);
  const tname = titles.selectedName();
  // テスト対策（data/tests.json の current）
  const test = tests.current();
  const testBtn = test ? (() => {
    const sm = tests.summary(test);
    const left = tests.daysLeft(test);
    return `<button class="btn tr-test" data-k="test"><span>${escapeHtml(test.name)}対策</span>` +
      `<small>${left != null ? (left === 0 ? '今日がテスト！　' : `テストまであと ${left} 日　`) : ''}範囲 ${sm.units} 単元・覚えた ${sm.qMastered} / ${sm.qTotal} 問</small></button>`;
  })() : '';
  view().innerHTML =
    (portrait.heroImage() ? `<div class="tr-hero-art" style="background-image:url('${portrait.heroImage()}')"></div>` : '') +
    `<h2 class="screen-head">修行</h2>` +
    `<p class="tr-sub">${tname ? `<span class="tr-title-tag">〔${escapeHtml(tname)}〕</span>` : ''}${escapeHtml(fullName(g, 'hero'))}の刻印　｜　基礎力 Lv ${base}</p>` +
    `<button class="btn tr-daily${ds.doneToday ? ' done' : ''}" data-k="daily">` +
    `<span>今日の試練${ds.doneToday ? '　―　達成！' : ''}</span>` +
    `<small>${ds.streak ? `連続 ${ds.streak} 日` : 'きょうから連続記録を始めよう'}${ds.best > 1 ? `（最高 ${ds.best} 日）` : ''}` +
    `${tests.dailyTest() ? '　｜　テスト範囲から出題中' : ''}</small></button>` +
    testBtn +
    `<div class="tr-list">${rows}</div>` +
    `<p class="tr-master">単元マスター ${mu.mastered} / ${mu.total}　<small>（系統を選ぶと、単元ごとに見られます）</small></p>` +
    `<button class="btn tr-curse" data-k="curse" ${curses.length ? '' : 'disabled'}>` +
    `忘却の呪いを解く（${curses.length}）</button>` +
    `<div class="row-btns tr-mock"><button class="btn" data-k="mock">模擬戦</button>` +
    `<button class="btn" data-k="mockboss">試練（ボス戦）</button></div>` +
    `<button class="btn" data-k="rival">${escapeHtml(g.names.rival || 'ライバル')}と手合わせ</button>` +
    `<button class="btn" data-k="titles">称号（${titles.all().filter((t) => titles.has(t.id)).length} / ${titles.all().length}）</button>` +
    `<p class="tr-hint">★は特異系統（経験値1.5倍）。系統を選ぶと単元を選べます。</p>` +
    `<button class="btn" data-k="back">${ctx.autosave ? 'タイトルへ' : '物語へ戻る'}</button>`;
  view().querySelectorAll('.tr-sys').forEach((b) =>
    b.addEventListener('click', () => { sound.se('select'); units(b.dataset.s); }));
  view().querySelector('[data-k="curse"]').onclick = () => {
    sound.se('select');
    run(cursedPool(), { title: '忘却の呪いを解く', subject: null, curseMode: true });
  };
  view().querySelector('[data-k="mock"]').onclick = () => { sound.se('select'); mock('training_shade'); };
  view().querySelector('[data-k="mockboss"]').onclick = () => { sound.se('select'); mock('training_shade_boss'); };
  view().querySelector('[data-k="rival"]').onclick = () => { sound.se('select'); mock('rival_spar'); };
  view().querySelector('[data-k="titles"]').onclick = () => { sound.se('select'); titlesView(); };
  const tb = view().querySelector('[data-k="test"]');
  if (tb) tb.onclick = () => { sound.se('select'); testView(test); };
  view().querySelector('[data-k="daily"]').onclick = () => {
    sound.se('select');
    const list = daily.todaysQuestions(g);
    if (!list.length) { toast('確認済みの問題がまだありません'); return; }
    run(list, { title: '今日の試練', subject: null, dailyMode: true });
  };
  bindBack(() => ctx.onExit());
}

// ----- 模擬戦：第四部の確認済み問題でバトルする。負けても死なない -----
async function mock(enemyId) {
  // 範囲（部）を選ぶ。確認済みの問題がある部が2つ以上あるときだけ聞く
  const parts = [...new Set(Q.filter().filter((q) => q.part > 0).map((q) => q.part))].sort((a, b) => b - a);
  let part = parts[0];
  if (parts.length > 1) {
    part = await dialog('どの範囲の問題で戦う？',
      parts.map((p, i) => ({ label: Q.partName(p), value: p, primary: i === 0 })).concat([{ label: 'やめる', value: null }]));
    if (part == null) return;
  }
  const result = await battle.run(enemyId, { mock: true, part });
  showScreen('training');
  effects.setBg('title', true);
  sound.bgm('calm');
  if (result === 'skip') {
    toast('確認済みの問題がまだありません');
  } else if (ctx.autosave && ctx.autosave()) {
    toast('戦いの成果を記録しました');
  }
  home();
}

/** 呪いになっている問題のうち、いま出せるもの（確認済み） */
function cursedPool() {
  const g = S.game;
  return (g.curses || []).map((id) => Q.bank.byId[id]).filter((q) => q && q.checked);
}

// ----- 単元と問題数を選ぶ -----
function units(subject) {
  const all = Q.filter({ subject, checkedOnly: false }).filter((q) => q.part > 0);
  // 単元を部ごとにまとめる（新しい範囲を上に）
  const parts = [...new Set(all.map((q) => q.part))].sort((a, b) => b - a);
  const byPart = parts.map((p) => {
    const us = [];
    for (const q of all) if (q.part === p && !us.includes(q.unit)) us.push(q.unit);
    return { p, us };
  });
  let chosen = null; // null ＝ すべての単元
  const okCount = (u) => Q.filter({ subject, unit: u || undefined }).filter((q) => q.part > 0).length;
  const waitCount = (u) => all.filter((q) => (!u || q.unit === u) && !q.checked).length;

  const draw = () => {
    const item = (u, label) => {
      const n = okCount(u);
      const w = waitCount(u);
      const ms = mastery.unitStats(S.game, subject, u);
      const info = `覚えた ${ms.mastered}/${ms.total}` + (ms.rate == null ? '' : `・正答率 ${ms.rate}%`);
      return `<button class="tr-unit${chosen === u ? ' on' : ''}${ms.done ? ' mastered' : ''}" data-u="${u ? escapeHtml(u) : ''}" ${n ? '' : 'disabled'}>` +
        `<span>${ms.done ? '<em class="tr-badge">マスター</em>' : ''}${escapeHtml(label)}</span>` +
        `<small>${n}問${w ? `（確認待ち ${w}問）` : ''}　${info}</small></button>`;
    };
    view().innerHTML =
      `<h2 class="screen-head c-${subject}">${sysName(subject)}の修行</h2>` +
      `<p class="tr-sub">単元を選んでください<br><small>「覚えた」＝2回以上正解し、最後も正解した問題。全部覚えると「マスター」</small></p>` +
      `<div class="tr-list">${item(null, 'すべての単元から')}` +
      byPart.map(({ p, us }) => `<p class="tr-part">${escapeHtml(Q.partName(p))}</p>` + us.map((u) => item(u, u)).join('')).join('') +
      `</div>` +
      `<p class="tr-sub">問題の数</p>` +
      `<div class="seg tr-count">${growth.balance.training.counts.map((c) =>
        `<button data-c="${c}" class="${c === count ? 'on' : ''}">${c}問</button>`).join('')}</div>` +
      `<div class="row-btns"><button class="btn" data-k="back">もどる</button>` +
      `<button class="btn primary" data-k="go" ${okCount(chosen) ? '' : 'disabled'}>修行開始</button></div>`;
    view().querySelectorAll('.tr-unit').forEach((b) => b.addEventListener('click', () => {
      sound.se('select');
      chosen = b.dataset.u || null;
      draw();
    }));
    view().querySelectorAll('.tr-count button').forEach((b) => b.addEventListener('click', () => {
      sound.se('select');
      count = Number(b.dataset.c);
      draw();
    }));
    view().querySelector('[data-k="go"]').onclick = () => {
      sound.se('select');
      const pool = Q.filter({ subject, unit: chosen || undefined }).filter((q) => q.part > 0);
      run(pool, { title: chosen || 'すべての単元', subject });
    };
    bindBack(home);
  };
  draw();
}

// ----- 修行の本体 -----
function pick(pool, n, curseMode) {
  const g = S.game;
  if (curseMode) return Q.shuffle([...pool]).slice(0, n);
  const cursed = Q.shuffle(pool.filter((q) => g.curses.includes(q.id)));
  const rest = pool.filter((q) => !g.curses.includes(q.id));
  const nc = Math.min(cursed.length, Math.ceil(n * growth.balance.training.cursePriority));
  // 呪い以外は、その系統の刻印Lvに合った難易度の割合で選ぶ（Lvが上がるほど難しい問題が増える）
  const picked = [];
  const left = [...rest];
  while (picked.length < n - nc && left.length) {
    const q = Q.pickByLevel(left, g.stats[q0(left).subject].lv, growth.balance.difficulty?.bands);
    picked.push(q);
    left.splice(left.indexOf(q), 1);
  }
  const list = cursed.slice(0, nc).concat(picked);
  if (list.length < n) list.push(...cursed.slice(nc, nc + n - list.length));
  return Q.shuffle(list);
}

// 単元の問題はどれも同じ系統なので、先頭の問題の系統を使う
const q0 = (list) => list[0];

async function run(pool, { title, subject, curseMode = false, dailyMode = false, remake = null }) {
  const g = S.game;
  // remake があるとき（テスト対策）は、選び方をその関数にまかせる
  const list = dailyMode ? pool : remake ? remake() : pick(pool, count, curseMode);
  if (!list.length) return;
  const res = answer.newTally();

  openOverlay('quiz');
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    const wasCursed = g.curses.includes(q.id);
    await ask(q, {
      label: sysName(q.subject) + '（' + SYSTEMS[q.subject].subject + '）' + (wasCursed ? '　呪' : ''),
      cls: 'c-' + q.subject,
      progress: `${i + 1} / ${list.length}`,
      onAnswer: (ok) => answer.process(g, q, ok, res),
    });
  }
  closeOverlay('quiz');

  const dr = dailyMode ? daily.complete(g, res.ok) : null;
  if (ctx.autosave) {
    const saved = ctx.autosave();
    if (saved && !dr) toast('修行の成果を記録しました');
  }
  titles.check(g);
  result(res, { title, subject, curseMode, dailyMode, pool, dr, remake });
}

function result(res, again) {
  const g = S.game;
  view().innerHTML =
    `<h2 class="screen-head">修行の成果</h2>` +
    `<p class="tr-sub">${escapeHtml(again.title)}</p>` +
    `<div class="tr-result">` +
    `<p class="tr-score">${res.ok} <small>/ ${res.total} 問正解</small></p>` +
    answer.summaryHtml(g, res) +
    `<p class="tr-dim">残りの呪い：${(g.curses || []).length}</p>` +
    (again.dr ? (again.dr.first
      ? `<p class="tr-good">今日の試練、達成！　連続 ${again.dr.streak} 日</p>` +
        (again.dr.bonus ? `<p class="c-${again.dr.bonus.subject}">達成のごほうび：${sysName(again.dr.bonus.subject)}に経験値 ＋${again.dr.bonus.exp}</p>` : '')
      : `<p class="tr-dim">今日の試練は達成ずみ（復習として解きました）</p>`) : '') +
    `</div>` +
    `<div class="tr-btns">${again.dailyMode ? '' : '<button class="btn primary" data-k="again">もう一度</button>'}` +
    `<button class="btn${again.dailyMode ? ' primary' : ''}" data-k="home">修行の入口へ</button></div>`;
  const ready = armAfter(600);
  const againBtn = view().querySelector('[data-k="again"]');
  if (againBtn) againBtn.onclick = () => {
    if (!ready()) return;
    sound.se('select');
    const pool = again.curseMode ? cursedPool() : again.pool;
    if (!pool.length && !again.remake) { toast('呪いはすべて解けました'); home(); return; }
    run(pool, again);
  };
  view().querySelector('[data-k="home"]').onclick = () => {
    if (!ready()) return;
    sound.se('select');
    home();
  };
}

// ----- テスト対策：範囲の単元の成績を見て、範囲から5教科まぜて解く -----
function testView(t) {
  const g = S.game;
  const left = tests.daysLeft(t);
  const sm = tests.summary(t);
  const blocks = tests.rangeUnits(t).map(({ subject, units: us }) =>
    `<p class="tr-part c-${subject}">${sysName(subject)}（${SYSTEMS[subject].subject}）</p>` +
    us.map((u) => {
      const ms = mastery.unitStats(g, subject, u);
      const info = `覚えた ${ms.mastered}/${ms.total}` + (ms.rate == null ? '' : `・正答率 ${ms.rate}%`);
      return `<div class="tr-unit tr-test-unit${ms.done ? ' mastered' : ''}">` +
        `<span>${ms.done ? '<em class="tr-badge">マスター</em>' : ''}${escapeHtml(u)}</span><small>${info}</small></div>`;
    }).join('')).join('');
  const weak = tests.weakUnits(t);
  view().innerHTML =
    `<h2 class="screen-head">${escapeHtml(t.name)}対策</h2>` +
    `<p class="tr-sub">${left != null ? (left === 0 ? '今日がテスト本番！<br>' : `テストまで あと <b>${left}</b> 日<br>`) : ''}` +
    `範囲 ${sm.units} 単元（マスター ${sm.mastered}）・覚えた ${sm.qMastered} / ${sm.qTotal} 問<br>` +
    `<small>範囲の単元から、5教科まぜて出題します。まだ覚えていない問題と、忘却の呪いを優先します。</small></p>` +
    `<p class="tr-sub">問題の数</p>` +
    `<div class="seg tr-count">${growth.balance.training.counts.map((c) =>
      `<button data-c="${c}" class="${c === count ? 'on' : ''}">${c}問</button>`).join('')}</div>` +
    `<button class="btn primary" data-k="mix" ${sm.qTotal ? '' : 'disabled'}>範囲からまぜて解く</button>` +
    `<button class="btn" data-k="weak" ${weak.length ? '' : 'disabled'}>苦手な単元をねらう` +
    `${weak.length ? `<small>（${weak.map((w) => escapeHtml(w.unit)).join('・')}）</small>` : '<small>（全部マスター！）</small>'}</button>` +
    `<div class="tr-list">${blocks}</div>` +
    `<button class="btn" data-k="back">修行の入口へ</button>`;
  view().querySelectorAll('.tr-count button').forEach((b) => b.addEventListener('click', () => {
    sound.se('select');
    count = Number(b.dataset.c);
    testView(t);
  }));
  view().querySelector('[data-k="mix"]').onclick = () => {
    sound.se('select');
    run([], { title: `${t.name}対策（範囲からまぜて）`, subject: null, remake: () => tests.pickMixed(tests.pool(t), count) });
  };
  view().querySelector('[data-k="weak"]').onclick = () => {
    sound.se('select');
    const ws = tests.weakUnits(t);
    const inWeak = (q) => ws.some((w) => w.subject === q.subject && w.unit === q.unit);
    run([], { title: `${t.name}対策（苦手な単元）`, subject: null, remake: () => tests.pickMixed(tests.pool(t).filter(inWeak), count) });
  };
  bindBack(home);
}

// ----- 称号の一覧：手に入れた称号を選ぶと、名前の横に付く -----
function titlesView() {
  const sel = titles.selectedName();
  const items = titles.all().map((t) => (titles.has(t.id)
    ? `<button class="tr-unit tr-titlebtn${sel === t.name ? ' on' : ''}" data-t="${escapeHtml(t.id)}"><span>${escapeHtml(t.name)}</span><small>${escapeHtml(t.desc)}</small></button>`
    : `<div class="tr-unit locked"><span>？？？</span><small>${escapeHtml(t.desc)}</small></div>`)).join('');
  view().innerHTML =
    `<h2 class="screen-head">称号</h2>` +
    `<p class="tr-sub">手に入れた称号を選ぶと、名前の横に付きます<br><small>（${titles.all().filter((t) => titles.has(t.id)).length} / ${titles.all().length}）</small></p>` +
    `<div class="tr-list">${items}</div>` +
    `<div class="row-btns"><button class="btn" data-k="none">称号を外す</button><button class="btn" data-k="back">もどる</button></div>`;
  view().querySelectorAll('.tr-titlebtn').forEach((b) => b.addEventListener('click', () => {
    sound.se('select');
    titles.select(b.dataset.t);
    toast('称号を付けました');
    titlesView();
  }));
  view().querySelector('[data-k="none"]').onclick = () => { sound.se('select'); titles.select(null); titlesView(); };
  bindBack(home);
}
