// バトル画面の表示（HPバー、敵の姿、看破の演出、コマンド、結果）。
import { SYSTEMS, SYSTEM_KEYS, fullName } from './state.js';
import * as sound from './sound.js';
import * as answer from './answer.js';
import { $, armAfter, escapeHtml, sleep } from './ui.js';

const el = {};

export function setup(enemy, st, g) {
  const root = $('#screen-battle');
  root.innerHTML =
    `<div class="bt-top"><span class="bt-ename">${escapeHtml(enemy.name)}${enemy.boss ? '<small>BOSS</small>' : ''}</span>` +
    `<div class="bt-hp enemy"><i id="bt-ehp"></i></div></div>` +
    `<div class="bt-stage">${sprite(enemy)}` +
    `<div id="bt-barrier" class="bt-barrier"></div>` +
    `<div id="bt-kanpa" class="bt-kanpa">看破</div><div id="bt-float" class="bt-float"></div></div>` +
    `<div id="bt-msg" class="bt-msg"><div class="bt-speaker"></div><div class="bt-text"></div><div class="bt-next">▼</div></div>` +
    `<div class="bt-me"><div class="bt-me-head"><span>${escapeHtml(fullName(g, 'hero'))}</span><span id="bt-php-num"></span></div>` +
    `<div class="bt-hp me"><i id="bt-php"></i></div>` +
    `<div class="bt-combo" id="bt-combo"></div>` +
    `<div class="bt-chips" id="bt-chips">${SYSTEM_KEYS.map((k) =>
      `<span class="bt-chip c-${k}" data-s="${k}">${SYSTEMS[k].name}<b></b></span>`).join('')}</div></div>` +
    `<div id="bt-cmd" class="bt-cmd"></div>`;
  for (const id of ['bt-ehp', 'bt-php', 'bt-php-num', 'bt-combo', 'bt-sprite', 'bt-barrier', 'bt-kanpa', 'bt-float', 'bt-msg', 'bt-cmd', 'bt-chips']) {
    el[id] = document.getElementById(id);
  }
  update(st, g);
}

/** 敵の姿：image があれば絵、なければ look の影絵 */
function sprite(enemy) {
  if (enemy.image) {
    return `<div id="bt-sprite" class="bt-sprite pic${enemy.boss ? ' boss' : ''}">` +
      `<img src="${escapeHtml(enemy.image)}" alt="" draggable="false" decoding="async"></div>`;
  }
  return `<div id="bt-sprite" class="bt-sprite ${escapeHtml(enemy.look || 'uro')}">` +
    `<span class="eye l"></span><span class="eye r"></span><span class="mouth"></span></div>`;
}

export function update(st, g) {
  el['bt-ehp'].style.width = (100 * st.ehp / st.enemy.hp) + '%';
  el['bt-php'].style.width = (100 * st.php / st.pmax) + '%';
  el['bt-php'].classList.toggle('low', st.php / st.pmax < 0.3);
  $('#screen-battle').classList.toggle('danger', st.php > 0 && st.php / st.pmax < 0.3);
  el['bt-php-num'].textContent = `HP ${st.php} / ${st.pmax}`;
  // 五芒：正解した系統の紋が、その系統の色で光る
  el['bt-combo'].innerHTML = '<span>五芒</span>' +
    (st.usable || []).map((k) => `<i class="c-${k}${st.gobou.has(k) ? ' on' : ''}" title="${SYSTEMS[k].name}"></i>`).join('') +
    (st.gobou.size >= st.need ? '<em>奥義</em>' : '');
  // 結界
  const bar = el['bt-barrier'];
  if (bar) {
    bar.className = 'bt-barrier' + (st.barrier ? ` show c-${st.barrier.s}` : '');
    bar.innerHTML = st.barrier ? `<span>${SYSTEMS[st.barrier.s].name}の結界</span>` : '';
  }
  el['bt-chips'].querySelectorAll('.bt-chip').forEach((c) => {
    const k = c.dataset.s;
    c.querySelector('b').textContent = ' Lv' + g.stats[k].lv;
    c.classList.toggle('tokui', g.tokui === k);
  });
}

/** 文を出して、タップを待つ */
export function say(text, speaker = '') {
  if (!text) return Promise.resolve();
  const box = el['bt-msg'];
  box.querySelector('.bt-speaker').textContent = speaker || '';
  box.querySelector('.bt-text').textContent = text;
  box.classList.toggle('narr', !speaker);
  box.classList.remove('show');
  void box.offsetWidth;
  box.classList.add('show');
  return new Promise((resolve) => {
    const ready = armAfter(350);
    const screen = $('#screen-battle');
    const onTap = (e) => {
      if (e.target.closest('#bt-cmd button')) return;
      if (!ready()) return;
      screen.removeEventListener('click', onTap);
      resolve();
    };
    screen.addEventListener('click', onTap);
  });
}

/** 攻撃に使う系統を選ぶ。系統のキーか 'ougi' を返す */
export function command(st, g, usable) {
  const cmd = el['bt-cmd'];
  el['bt-msg'].querySelector('.bt-speaker').textContent = '';
  el['bt-msg'].querySelector('.bt-text').textContent = st.barrier
    ? `結界：${SYSTEMS[st.barrier.s].name}でなければ通らない`
    : 'どの術で攻める？';
  el['bt-msg'].classList.add('narr');
  const ougi = st.gobou.size >= st.need;
  cmd.innerHTML = (ougi ? `<button class="btn primary bt-ougi" data-c="ougi">領域奥義を放つ${st.barrier ? '（結界ごと貫く）' : ''}</button>` : '') +
    `<div class="bt-sys">${SYSTEM_KEYS.map((k) => {
      const can = usable.includes(k);
      const weak = st.weakKnown && st.weak === k;
      const link = (st.partnerSystems || []).includes(k);
      const mr = st.mikiriRate ? st.mikiriRate(k) : 1;
      const tags = [
        st.barrier ? (st.barrier.s === k ? '<b class="tag-break">結界破り</b>' : '<b class="tag-block">弾かれる</b>') : '',
        mr < 1 ? `<b class="tag-mikiri">見切られ${Math.round(mr * 100)}％</b>` : '',
        weak ? '弱点' : '',
        link ? '連携' : '',
      ].filter(Boolean);
      return `<button class="btn c-${k}${link ? ' link' : ''}${st.barrier && st.barrier.s !== k ? ' blocked' : ''}" data-c="${k}" ${can ? '' : 'disabled'}>` +
        `<span>${SYSTEMS[k].name}${g.tokui === k ? '（特異）' : ''}</span>` +
        `<small>Lv${g.stats[k].lv}・問題${st.diffLabel ? st.diffLabel(k) : ''}${tags.length ? '・' + tags.join('・') : ''}${can ? '' : '（問題なし）'}</small></button>`;
    }).join('')}</div>`;
  return new Promise((resolve) => {
    const ready = armAfter(500);
    cmd.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      if (!ready()) return;
      sound.se('select');
      cmd.innerHTML = '';
      resolve(b.dataset.c);
    }));
  });
}

/**
 * 術式（難易度の組み合わせ）を選ぶ。選んだ番号か、'back'（系統を選びなおす。攻撃のときだけ）を返す。
 * 「威力の目安」は、難易度ごとの倍率（levelRate）の合計で、3つの中の大・中・小を出す。
 */
export function chooseSet(sets, { s, mode, rates }) {
  const cmd = el['bt-cmd'];
  const name = SYSTEMS[s].name;
  el['bt-msg'].querySelector('.bt-speaker').textContent = '';
  el['bt-msg'].querySelector('.bt-text').textContent = mode === 'defense'
    ? `${name}の紋が狙われている。どの術式で受ける？\n（難しいほど、防いだときの反撃が強い）`
    : mode === 'ougi'
      ? `領域奥義・${name}。どの術式で放つ？`
      : `${name}で攻める。どの術式にする？\n（難しいほど、当たったときの威力が大きい）`;
  el['bt-msg'].classList.add('narr');
  const power = sets.map((set) => set.reduce((a, l) => a + (rates[l - 1] || 1), 0));
  const lo = Math.min(...power);
  const hi = Math.max(...power);
  const size = (p) => (lo === hi ? '中' : p === hi ? '大' : p === lo ? '小' : '中');
  cmd.innerHTML = `<div class="bt-sets">${sets.map((set, i) =>
    `<button class="btn c-${s} bt-set" data-i="${i}">` +
    `<span class="bt-stars">${set.map((l) => `<i>${'★'.repeat(l)}</i>`).join('')}</span>` +
    `<small>${mode === 'defense' ? '反撃' : '威力'}の目安：${size(power[i])}</small></button>`).join('')}</div>` +
    (mode === 'defense' ? '' : '<button class="btn small bt-back" data-i="back">系統を選びなおす</button>');
  return new Promise((resolve) => {
    const ready = armAfter(500);
    cmd.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      if (!ready()) return;
      sound.se('select');
      cmd.innerHTML = '';
      resolve(b.dataset.i === 'back' ? 'back' : Number(b.dataset.i));
    }));
  });
}

/** 看破：敵の目が光り、「看破」の文字、狙われた系統の紋にひびが入る */
export async function kanpa(target) {
  sound.se('kanpa');
  el['bt-sprite'].classList.add('glare');
  el['bt-kanpa'].classList.remove('show');
  void el['bt-kanpa'].offsetWidth;
  el['bt-kanpa'].classList.add('show');
  el['bt-chips'].querySelectorAll('.bt-chip').forEach((c) => c.classList.toggle('cracked', c.dataset.s === target));
  await sleep(1300);
}

export function clearKanpa() {
  el['bt-sprite'].classList.remove('glare');
  el['bt-kanpa'].classList.remove('show');
  el['bt-chips'].querySelectorAll('.bt-chip').forEach((c) => c.classList.remove('cracked'));
}

function floatText(text, cls) {
  const f = document.createElement('div');
  f.className = 'bt-pop ' + cls;
  f.textContent = text;
  el['bt-float'].appendChild(f);
  setTimeout(() => f.remove(), 1200);
}

export function hitEnemy(dmg, weak) {
  floatText((weak ? '弱点！ ' : '') + dmg, weak ? 'weak' : 'hit');
  const s = el['bt-sprite'];
  s.classList.remove('hurt');
  void s.offsetWidth;
  s.classList.add('hurt');
}

/** ボスが回復したときの表示（緑の数字） */
export function healEnemy(n) {
  floatText('+' + n, 'heal');
  sound.se('rustle');
}

/** ボス登場のカットイン：名前を大きく出す */
export async function bossCutin(enemy) {
  const root = $('#screen-battle');
  const c = document.createElement('div');
  c.className = 'bt-cutin';
  c.innerHTML = `<div class="bt-cutin-band"><small>BOSS</small><b>${escapeHtml(enemy.name)}</b></div>`;
  root.appendChild(c);
  sound.se('impact');
  setTimeout(() => sound.se('kanpa'), 250);
  await sleep(1900);
  c.classList.add('out');
  await sleep(400);
  c.remove();
}

export function hitPlayer(dmg) {
  floatText('-' + dmg, 'me');
}

export function defeatEnemy() {
  el['bt-sprite'].classList.add('dying');
}

/** 結果を出して、ボタンを待つ */
export function result(res, tally, g) {
  const cmd = el['bt-cmd'];
  cmd.innerHTML =
    `<div class="bt-result ${res}"><p class="bt-result-title">${res === 'win' ? '勝利' : '敗北'}</p>` +
    `<p class="tr-dim">${tally.ok} / ${tally.total} 問正解</p>` +
    answer.summaryHtml(g, tally) +
    `</div><button class="btn primary" data-k="ok">続ける</button>`;
  return new Promise((resolve) => {
    const ready = armAfter(800);
    cmd.querySelector('[data-k="ok"]').addEventListener('click', () => {
      if (!ready()) return;
      sound.se('select');
      resolve();
    });
  });
}
