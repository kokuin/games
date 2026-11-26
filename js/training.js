// 修行モード：系統と単元を選んで問題を解き、刻印Lvを上げる。間違えた問題は「忘却の呪い」になる。
// 出すのは親が確認した（checked: true）問題だけ。
import { S, SYSTEMS, SYSTEM_KEYS } from './state.js';
import * as sound from './sound.js';
import * as effects from './effects.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import { ask } from './quiz.js';
import { $, showScreen, openOverlay, closeOverlay, escapeHtml, toast, armAfter } from './ui.js';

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
  view().innerHTML =
    `<h2 class="screen-head">修行</h2>` +
    `<p class="tr-sub">${escapeHtml(g.names.hero || '')}の刻印　｜　基礎力 Lv ${base}</p>` +
    `<div class="tr-list">${rows}</div>` +
    `<button class="btn tr-curse" data-k="curse" ${curses.length ? '' : 'disabled'}>` +
    `忘却の呪いを解く（${curses.length}）</button>` +
    `<p class="tr-hint">★は特異系統（経験値1.5倍）。系統を選ぶと単元を選べます。</p>` +
    `<button class="btn" data-k="back">${ctx.autosave ? 'タイトルへ' : '物語へ戻る'}</button>`;
  view().querySelectorAll('.tr-sys').forEach((b) =>
    b.addEventListener('click', () => { sound.se('select'); units(b.dataset.s); }));
  view().querySelector('[data-k="curse"]').onclick = () => {
    sound.se('select');
    run(cursedPool(), { title: '忘却の呪いを解く', subject: null, curseMode: true });
  };
  bindBack(() => ctx.onExit());
}

/** 呪いになっている問題のうち、いま出せるもの（確認済み） */
function cursedPool() {
  const g = S.game;
  return (g.curses || []).map((id) => Q.bank.byId[id]).filter((q) => q && q.checked);
}

// ----- 単元と問題数を選ぶ -----
function units(subject) {
  const all = Q.filter({ subject, checkedOnly: false }).filter((q) => q.part > 0);
  const names = [];
  for (const q of all) if (!names.includes(q.unit)) names.push(q.unit);
  let chosen = null; // null ＝ すべての単元
  const okCount = (u) => Q.filter({ subject, unit: u || undefined }).filter((q) => q.part > 0).length;
  const waitCount = (u) => all.filter((q) => (!u || q.unit === u) && !q.checked).length;

  const draw = () => {
    const item = (u, label) => {
      const n = okCount(u);
      const w = waitCount(u);
      return `<button class="tr-unit${chosen === u ? ' on' : ''}" data-u="${u ? escapeHtml(u) : ''}" ${n ? '' : 'disabled'}>` +
        `<span>${escapeHtml(label)}</span><small>${n}問${w ? `（確認待ち ${w}問）` : ''}</small></button>`;
    };
    view().innerHTML =
      `<h2 class="screen-head c-${subject}">${sysName(subject)}の修行</h2>` +
      `<p class="tr-sub">単元を選んでください</p>` +
      `<div class="tr-list">${item(null, 'すべての単元から')}${names.map((u) => item(u, u)).join('')}</div>` +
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
  const rest = Q.shuffle(pool.filter((q) => !g.curses.includes(q.id)));
  const nc = Math.min(cursed.length, Math.ceil(n * growth.balance.training.cursePriority));
  const list = cursed.slice(0, nc).concat(rest.slice(0, n - nc));
  if (list.length < n) list.push(...cursed.slice(nc, nc + n - list.length));
  return Q.shuffle(list);
}

async function run(pool, { title, subject, curseMode = false }) {
  const g = S.game;
  const list = pick(pool, count, curseMode);
  if (!list.length) return;
  const res = { ok: 0, total: list.length, exp: {}, ups: [], cursed: 0, lifted: 0, forgot: 0 };

  openOverlay('quiz');
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    const wasCursed = g.curses.includes(q.id);
    await ask(q, {
      label: sysName(q.subject) + '（' + SYSTEMS[q.subject].subject + '）' + (wasCursed ? '　呪' : ''),
      cls: 'c-' + q.subject,
      progress: `${i + 1} / ${list.length}`,
      onAnswer: (ok) => onAnswer(g, q, ok, res),
    });
  }
  closeOverlay('quiz');

  if (ctx.autosave) {
    const saved = ctx.autosave();
    if (saved) toast('修行の成果を記録しました');
  }
  result(res, { title, subject, curseMode, pool });
}

function onAnswer(g, q, ok, res) {
  const r = growth.record(g, q, ok);
  let html = '';
  let silent = false;
  let wait = 500;
  if (ok) {
    res.ok++;
    const e = growth.expFor(g, q);
    const lv = growth.addExp(g, q.subject, e);
    res.exp[q.subject] = (res.exp[q.subject] || 0) + e;
    html += `<p class="q-gain c-${q.subject}">＋${e} 経験値${g.tokui === q.subject ? '（特異）' : ''}</p>`;
    if (lv.after > lv.before) {
      res.ups.push({ s: q.subject, lv: lv.after });
      html += `<p class="q-levelup c-${q.subject}">刻印Lv UP！　${sysName(q.subject)} Lv ${lv.after}</p>`;
      setTimeout(() => sound.se('levelup'), 250);
    }
    if (r.lifted) {
      res.lifted++;
      html += `<p class="q-lift">忘却の呪いが解けた</p>`;
    }
  } else if (r.forgotten) {
    // 以前は正解していた問題を間違えた：強めの演出
    res.forgot++;
    if (r.cursed) res.cursed++;
    effects.forget();
    sound.se('forget');
    silent = true;
    wait = 2300;
    html += `<p class="q-forgot">……覚えていたはずの知識が、喰われた。<br>忘却の呪いが刻まれた。</p>`;
  } else if (r.cursed) {
    res.cursed++;
    html += `<p class="q-curse">忘却の呪いが刻まれた<small>修行で正解すると解ける</small></p>`;
  }
  return { html, silent, wait };
}

function result(res, again) {
  const g = S.game;
  const expRows = Object.entries(res.exp).map(([k, e]) =>
    `<p class="c-${k}">${sysName(k)}　＋${e}　（Lv ${g.stats[k].lv}）</p>`).join('');
  const ups = res.ups.length
    ? `<p class="tr-up">刻印Lv UP：${res.ups.map((u) => `${sysName(u.s)} Lv${u.lv}`).join('、')}</p>` : '';
  view().innerHTML =
    `<h2 class="screen-head">修行の成果</h2>` +
    `<p class="tr-sub">${escapeHtml(again.title)}</p>` +
    `<div class="tr-result">` +
    `<p class="tr-score">${res.ok} <small>/ ${res.total} 問正解</small></p>` +
    (expRows || '<p class="tr-dim">経験値は得られなかった……</p>') + ups +
    (res.forgot ? `<p class="tr-bad">忘れていた問題：${res.forgot}問</p>` : '') +
    (res.cursed ? `<p class="tr-bad">新たな忘却の呪い：${res.cursed}</p>` : '') +
    (res.lifted ? `<p class="tr-good">解けた呪い：${res.lifted}</p>` : '') +
    `<p class="tr-dim">残りの呪い：${(g.curses || []).length}</p>` +
    `</div>` +
    `<div class="tr-btns"><button class="btn primary" data-k="again">もう一度</button>` +
    `<button class="btn" data-k="home">修行の入口へ</button></div>`;
  const ready = armAfter(600);
  view().querySelector('[data-k="again"]').onclick = () => {
    if (!ready()) return;
    sound.se('select');
    const pool = again.curseMode ? cursedPool() : again.pool;
    if (!pool.length) { toast('呪いはすべて解けました'); home(); return; }
    run(pool, again);
  };
  view().querySelector('[data-k="home"]').onclick = () => {
    if (!ready()) return;
    sound.se('select');
    home();
  };
}
