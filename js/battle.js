// バトル：攻撃は好きな系統を選んで答える。防御は敵の「看破」で、いちばん弱い系統から出題され、煽られる。
// 敵は data/enemies.json、煽りセリフは data/taunts/、数値は data/balance.json。
import { S, SYSTEMS, SYSTEM_KEYS, fillNames } from './state.js';
import { fetchJson } from './scenario.js';
import * as sound from './sound.js';
import * as effects from './effects.js';
import * as growth from './growth.js';
import * as Q from './questions.js';
import * as answer from './answer.js';
import * as view from './battle-view.js';
import { ask } from './quiz.js';
import { openOverlay, closeOverlay, showScreen, sleep } from './ui.js';

const enemies = {};
const taunts = {};
let partners = {}; // 相棒（data/partners.json）

export async function loadAll() {
  try {
    partners = (await fetchJson('data/partners.json')).partners || {};
  } catch (e) {
    console.warn('data/partners.json が読めません', e);
  }
  try {
    taunts._common = await fetchJson('data/taunts/common.json'); // どの敵にも使う共通のセリフ
  } catch (e) {
    console.warn('data/taunts/common.json が読めません', e);
    taunts._common = {};
  }
  const data = await fetchJson('data/enemies.json');
  for (const e of data.enemies) enemies[e.id] = e;
  const names = [...new Set(data.enemies.map((e) => e.taunts).filter(Boolean))];
  await Promise.all(names.map(async (n) => {
    try {
      taunts[n] = await fetchJson(`data/taunts/${n}.json`);
    } catch (e) {
      console.error('煽りセリフが読めません:', n, e);
      taunts[n] = {};
    }
  }));
}

export function has(id) {
  return !!enemies[id];
}
export function get(id) {
  return enemies[id];
}

const B = () => growth.balance.battle;

// ----- 数値 -----
export function maxHp(g) {
  return B().hpBase + B().hpPerLevel * growth.baseLevel(g);
}
function defense(g) {
  return Math.floor(B().defPerLevel * growth.baseLevel(g));
}
function attackPower(g, s) {
  return B().atkBase + B().atkPerLevel * g.stats[s].lv;
}

// ----- 問題の選び方 -----
// 本編には確認済みの問題だけを出す。ただし「小学校の復習」（part 0）だけは、
// 確認済みがないときに未確認の問題で補う（序章を遊べなくならないように。適性診断と同じ扱い）。
function makePools(enemy, part = enemy.part) {
  const pools = {};
  for (const k of SYSTEM_KEYS) {
    let list = Q.filter({ subject: k, part });
    if (!list.length && part === 0) list = Q.filter({ subject: k, part: 0, checkedOnly: false });
    pools[k] = { list, used: [] };
  }
  return pools;
}
/** 指定の難易度の問題を、同じ戦いの中ではなるべく同じ問題を出さずに選ぶ（その難易度がなければ近い難易度） */
function pickAt(pool, level) {
  let rest = pool.list.filter((q) => !pool.used.includes(q.id));
  if (!rest.length) { pool.used = []; rest = pool.list; }
  const have = [...new Set(rest.map((q) => q.level || 1))];
  const lv = have.sort((a, b) => Math.abs(a - level) - Math.abs(b - level) || a - b)[0];
  const cand = rest.filter((q) => (q.level || 1) === lv);
  const q = cand[Math.floor(Math.random() * cand.length)];
  pool.used.push(q.id);
  return q;
}

/**
 * 術式（難易度の組み合わせ）を setCount 個つくる。1つの術式は perTurn 問。
 * 難易度は、刻印Lv に合わせた重み（balance.json の difficulty.bands）でランダムに選ぶ。
 */
function makeSets(pool, lv) {
  const band = [...(growth.balance.difficulty?.bands || [])].sort((a, b) => b.minLv - a.minLv).find((b) => lv >= b.minLv);
  const w = band ? band.weights : [1, 1, 1];
  const have = [1, 2, 3].filter((l) => pool.list.some((q) => (q.level || 1) === l));
  const total = have.reduce((s, l) => s + (w[l - 1] || 0), 0);
  const draw = () => {
    if (total <= 0) return have[0];
    let r = Math.random() * total;
    return have.find((l) => (r -= (w[l - 1] || 0)) < 0) ?? have[have.length - 1];
  };
  const n = B().perTurn || 3;
  const m = B().setCount || 3;
  const sets = [];
  const seen = new Set();
  for (let i = 0; i < 60 && sets.length < m; i++) {
    const set = Array.from({ length: n }, draw).sort((a, b) => a - b);
    const key = set.join('');
    if (seen.has(key) && i < 40) continue; // なるべくちがう組み合わせにする
    seen.add(key);
    sets.push(set);
  }
  return sets;
}

/**
 * いっしょに戦う相棒（フラグ「相棒」）。修行の模擬戦、相棒がいない場面（フラグ「相棒不在」）、
 * カナメが虚ろのあいだは連携しない。
 */
function activePartner(g, opts) {
  const f = g.flags || {};
  const id = f['相棒'];
  // 最終決戦（敵の allLink）：仲間全員といっしょに戦うので、どの系統でも連携になる
  if (opts.allLink && !opts.mock && partners['全員']) return { id: '全員', ...partners['全員'], systems: [...SYSTEM_KEYS] };
  if (!id || opts.mock || Number(f['相棒不在']) >= 1) return null;
  if (id === 'カナメ' && Number(f['カナメ虚ろ']) >= 1) return null;
  const p = partners[id];
  return p ? { id, ...p } : null;
}
function partnerLine(p, key) {
  const list = p[key] || [];
  if (!list.length) return '';
  const g = S.game;
  return fillNames(list[Math.floor(Math.random() * list.length)], g);
}

// ----- 煽りセリフ -----
function line(set, key, vars, index = null) {
  const t = taunts[set] || {};
  let list = t[key] ?? (taunts._common || {})[key];
  if (list && !Array.isArray(list)) list = list[vars.s] || list.any;
  if (!list || !list.length) return '';
  const s = index == null ? list[Math.floor(Math.random() * list.length)] : list[Math.min(index, list.length - 1)];
  const g = S.game;
  return fillNames(s, g)
    .replaceAll('{系統}', vars.s ? SYSTEMS[vars.s].name : '')
    .replaceAll('{Lv}', vars.s ? String(g.stats[vars.s].lv) : '');
}

/**
 * バトルをする。'win' か 'lose' を返す。
 * opts.mock：修行の模擬戦（負けても死なない。呼び出し側が扱う）
 */
export async function run(id, opts = {}) {
  const g = S.game;
  // 名前や文の {主人公} {ライバル} を置きかえた敵
  const name = (s) => fillNames(s, g);
  const enemy = { ...enemies[id], name: name(enemies[id].name), intro: name(enemies[id].intro) };

  // ボスは、忘却の呪いが多いほど強くなる
  const curses = (g.curses || []).length;
  const curseBoost = enemy.boss ? Math.min(B().curseMax, B().cursePerOne * curses) : 0;
  if (curseBoost > 0) {
    enemy.hp = Math.round(enemy.hp * (1 + curseBoost));
    enemy.atk = Math.round(enemy.atk * (1 + curseBoost));
  }
  // ボス以外は、1ターンに何問も答えるので体力を少なめに（balance.json の mobHpRate）
  if (!enemy.boss && B().mobHpRate) enemy.hp = Math.max(1, Math.round(enemy.hp * B().mobHpRate));
  // 推奨Lv（基礎力）との差：足りないほど苦しく、上回るほど楽になる
  const base = growth.baseLevel(g);
  const gap = enemy.recLv ? Math.max(-B().maxGap, Math.min(B().maxGap, enemy.recLv - base)) : 0;
  const takenRate = Math.max(0.4, 1 + B().takenPerLv * gap);
  const dealtRate = Math.max(0.3, 1 - B().dealtPerLv * gap);

  const pools = makePools(enemy, opts.part ?? enemy.part);
  const usable = SYSTEM_KEYS.filter((k) => pools[k].list.length);
  const tally = answer.newTally();

  // 出せる問題がひとつもないときは戦闘を省略する
  if (!usable.length) {
    return 'skip';
  }

  const st = {
    enemy,
    weak: enemy.weak === 'random' ? usable[Math.floor(Math.random() * usable.length)] : (enemy.weak || null),
    weakKnown: false,
    ehp: enemy.hp,
    php: maxHp(g),
    pmax: maxHp(g),
    streak: 0, // 防御で続けて外した回数（煽りのエスカレート用）
    // 五芒：正解した系統の紋が光る。ちがう系統で need 個そろうと奥義
    usable,
    gobou: new Set(),
    need: Math.min(B().comboMax || 5, usable.length),
    // 見切り：同じ系統で当てた回数（ほかの系統で当てると減る）
    mikiri: Object.fromEntries(SYSTEM_KEYS.map((k) => [k, 0])),
    mikiriSaid: new Set(),
    // 結界：{ s: 通る系統, left: 残りターン }
    barrier: null,
    sinceBarrier: 0,
  };
  const MK = B().mikiri || { perUse: 0, min: 1, recover: 1 };
  st.mikiriRate = (k) => Math.max(MK.min ?? 0.5, 1 - (MK.perUse || 0) * st.mikiri[k]);
  // ボス戦の結界（balance.json の barrier。敵ごとに enemies.json の barrier で上書き、false なら無し）
  const BAR = enemy.boss && enemy.barrier !== false && B().barrier
    ? { ...B().barrier, ...(typeof enemy.barrier === 'object' ? enemy.barrier : {}) } : null;
  const partner = activePartner(g, { ...opts, allLink: !!enemy.allLink });
  st.partnerSystems = partner ? partner.systems || [] : [];
  let linked = 0;
  // 制限時間（ふつうはなし。カンで答えずに、よく考えられるように）
  const time = enemy.timeLimit || B().bossTime || 0;
  const SCALE = B().damageScale ?? 1; // 1ターン3問なので、1問あたりのダメージの倍率
  const TAKEN = B().takenScale ?? SCALE; // 防御でまちがえたときに受けるダメージの倍率
  const say = (text, speaker = enemy.name) => view.say(text, speaker);

  if (enemy.bgm) sound.bgm(enemy.bgm);
  view.setup(enemy, st, g);
  showScreen('battle');
  if (enemy.boss && !opts.mock) await view.bossCutin(enemy);
  sound.se((enemy.look === 'rival' || enemy.look === 'haibara') ? 'impact' : 'ghoul');
  await say(enemy.intro || `${enemy.name}が現れた。`, '');
  const intro = line(enemy.taunts, 'intro', {});
  if (intro) await say(intro);
  if (enemy.recLv) {
    await say(`推奨 基礎力 Lv${enemy.recLv}（いまの基礎力 Lv${base}）` +
      (gap > 0 ? '\n……紋が細い。敵の力に押されている。' : gap < 0 ? '\n……紋に余裕がある。' : ''), '');
  }
  if (curseBoost > 0) {
    await say(`忘却の呪い（${curses}）が、${enemy.name}に力を与えている……`, '');
  }
  if (partner) {
    await say(partnerLine(partner, 'start'), partner.name);
    await say(`相棒：${partner.name}　―― ${partner.systems.map((k) => SYSTEMS[k].name).join('・')}で攻めると「連携」になる`, '');
  }

  // ボスは戦う前に弱点を宣告する
  if (enemy.boss) {
    const target = weakestUsable(g, usable);
    await view.kanpa(target);
    await say(line(enemy.taunts, 'declare', { s: target }) || `お前の弱点は……${SYSTEMS[target].name}だな。`);
  }

  const ask1 = (q, label, cls) => {
    openOverlay('quiz');
    return ask(q, {
      label, cls, progress: enemy.name, timeLimit: time,
      onAnswer: (ok) => answer.process(g, q, ok, tally),
    }).finally(() => closeOverlay('quiz'));
  };

  // 問題の難易度を決めるときの Lv（ボス戦は難しめ）
  const lvFor = (k) => g.stats[k].lv + (enemy.boss ? (growth.balance.difficulty?.bossLvBonus || 0) : 0);
  const levelRate = (q) => (B().levelRate || [1, 1, 1])[(q.level || 1) - 1] || 1;
  const stars = (q) => '★'.repeat(q.level || 1);
  // コマンドに出す「出やすい難しさ」（例：★〜★★）
  st.diffLabel = (k) => {
    const lv = lvFor(k);
    const band = [...(growth.balance.difficulty?.bands || [])].sort((a, b) => b.minLv - a.minLv).find((b) => lv >= b.minLv);
    const ls = band ? [1, 2, 3].filter((l) => band.weights[l - 1] > 0) : [1, 2, 3];
    const lo = Math.min(...ls), hi = Math.max(...ls);
    return lo === hi ? '★'.repeat(lo) : '★'.repeat(lo) + '〜' + '★'.repeat(hi);
  };

  // 五芒の紋をひとつ光らせる。そろった瞬間は知らせる
  const lightGobou = async (k) => {
    const before = st.gobou.size >= st.need;
    st.gobou.add(k);
    view.update(st, g);
    if (!before && st.gobou.size >= st.need) {
      sound.se('awaken');
      const t = line(enemy.taunts, 'gobou', {});
      if (t) await say(t);
      await say('五つの紋が光った！　領域奥義が放てる', '');
    }
  };

  for (;;) {
    // ===== 結界（ボス戦） =====
    if (BAR && !st.barrier && BAR.every > 0 && ++st.sinceBarrier >= BAR.every) {
      const bs = pickBarrier(g, st, BAR);
      if (bs) {
        st.barrier = { s: bs, left: BAR.turns || 1 };
        st.sinceBarrier = 0;
        sound.se('barrier');
        view.update(st, g);
        await say(line(enemy.taunts, 'barrier', { s: bs }));
        await say(`${enemy.name}が「${SYSTEMS[bs].name}の結界」をはった！\n${SYSTEMS[bs].name}でなければ、攻撃が通らない`, '');
      }
    }

    // ===== 攻撃ターン：系統を選び、術式（難易度の組み合わせ）を選んで、続けて答える =====
    let s, ougi, lvls;
    for (;;) {
      view.update(st, g);
      const choice = await view.command(st, g, usable);
      ougi = choice === 'ougi';
      s = ougi ? (g.tokui && pools[g.tokui].list.length ? g.tokui : strongest(g, usable)) : choice;
      const sets = makeSets(pools[s], lvFor(s));
      const k = await view.chooseSet(sets, { s, mode: ougi ? 'ougi' : 'attack', rates: B().levelRate || [1, 1, 1] });
      if (k !== 'back') { lvls = sets[k]; break; }
    }
    if (ougi) {
      st.gobou.clear();
      view.update(st, g);
      effects.fx('kokuin');
      sound.se('awaken');
      await sleep(500);
    }
    const link = !!partner && st.partnerSystems.includes(s);
    const mRate = ougi ? 1 : st.mikiriRate(s); // 見切り：同じ系統ばかりだと効きが落ちる（奥義は見切られない）
    // 3問すべて答えてから、まとめてダメージを出す（1問だけで倒しきれないように）
    const marks = [];
    let hits = 0;
    let sum = 0;
    for (let i = 0; i < lvls.length; i++) {
      const q = pickAt(pools[s], lvls[i]);
      const ok = await ask1(q, `${ougi ? '奥義' : '攻撃'} ${i + 1}/${lvls.length}：${SYSTEMS[s].name}`, 'c-' + s);
      marks.push(ok ? '○' : '×');
      if (!ok) continue;
      hits++;
      // 難しい問題ほど、強い術になる
      let dmg = attackPower(g, s) * levelRate(q) * SCALE;
      if (s === st.weak) dmg *= B().weakRate;
      if (s === g.tokui) dmg *= B().tokuiRate;
      if (ougi) dmg *= B().ougiRate;
      if (link) dmg *= B().partnerRate || 1.2;
      sum += dmg * mRate;
    }
    // 結界：指定の系統（または奥義）なら破れる。ほかの系統は弾かれる
    const bar = st.barrier;
    const passes = !bar || ougi || s === bar.s;
    let total = 0;
    if (hits > 0) {
      let d = sum;
      if (bar && passes) d *= BAR.breakRate || 1;
      if (!passes) d *= BAR.blockRate || 0;
      total = !passes && !(BAR.blockRate > 0) ? 0 : Math.max(B().minDamage, Math.round(d * dealtRate));
    }
    // 三連：全問正解なら、そのターンのダメージに追撃
    const triple = hits === lvls.length && total > 0 && (B().allCorrectRate || 1) > 1
      ? Math.max(1, Math.round(total * (B().allCorrectRate - 1))) : 0;
    const weakHit = hits > 0 && passes && s === st.weak;
    if (weakHit) st.weakKnown = true;
    const head = `${ougi ? '領域奥義・' : ''}${SYSTEMS[s].name}　${marks.join('')}`;
    if (hits === 0) {
      view.update(st, g);
      await say(`${head}\n術は不発に終わった……`, '');
    } else if (!passes) {
      view.update(st, g);
      await say(`${head}\n${total > 0 ? `結界にはばまれ、${total}のダメージしか通らない……` : '術は、結界に弾かれた！'}\n${SYSTEMS[bar.s].name}でなければ通らない`, '');
      if (total > 0) { st.ehp = Math.max(0, st.ehp - total); view.hitEnemy(total, false); view.update(st, g); }
      if (st.ehp <= 0) return finish('win');
    } else {
      const all = total + triple;
      st.ehp = Math.max(0, st.ehp - all);
      if (bar) st.barrier = null;
      sound.se('impact');
      if (triple) effects.fx('shake');
      view.hitEnemy(all, weakHit);
      view.update(st, g);
      if (link && (linked++ === 0 || Math.random() < 0.3)) await say(partnerLine(partner, 'link'), partner.name);
      await say(`${link ? '連携！　' : ''}${head}　${hits}問命中！\n合計 ${all} のダメージ` +
        `${triple ? `（三連の追撃 ＋${triple}）` : ''}${weakHit ? '　――弱点を突いた！' : ''}` +
        `${mRate < 1 ? `\n（見切られて、威力は${Math.round(mRate * 100)}％）` : ''}`, '');
      if (bar) {
        effects.fx('shake');
        await say(line(enemy.taunts, 'barrierBreak', { s }));
        await say('結界を破った！', '');
      }
      if (st.ehp <= 0) return finish('win');
    }
    if (hits > 0 && !ougi) {
      for (const k of SYSTEM_KEYS) if (k !== s) st.mikiri[k] = Math.max(0, st.mikiri[k] - (MK.recover ?? 1));
      st.mikiri[s]++;
      await lightGobou(s);
      // 同じ術を何度も当てると、敵が見切ったと告げる（その戦いで系統ごとに1回）
      if (st.mikiri[s] >= 2 && !st.mikiriSaid.has(s)) {
        st.mikiriSaid.add(s);
        await say(line(enemy.taunts, 'mikiri', { s }));
        await say(`${SYSTEMS[s].name}が見切られはじめた。ほかの術を当てると、見切りはうすれていく`, '');
      }
    } else if (hits === 0 && (B().gobou || {}).resetOnWrong) {
      st.gobou.clear();
      view.update(st, g);
    }
    // 結界は、破られなければ turns ターンで消える
    if (st.barrier && --st.barrier.left <= 0) {
      st.barrier = null;
      view.update(st, g);
      await say('結界が、ゆらいで消えた。', '');
    }

    // ===== 防御ターン（看破）：いちばん細い紋から、術式を選んで続けて答える =====
    const target = weakestUsable(g, usable);
    await view.kanpa(target);
    // 前の戦いと狙う系統が変わっていたら「以前とは違うな」（その戦いの最初の看破だけ）
    if (!st.kanpaDone && g.lastWeak && g.lastWeak !== target) {
      const ch = line(enemy.taunts, 'changed', { s: target });
      if (ch) await say(ch);
    }
    g.lastWeak = target;
    st.kanpaDone = true;
    await say(st.streak > 0
      ? line(enemy.taunts, 'wrong', { s: target }, st.streak - 1) || line(enemy.taunts, 'kanpa', { s: target })
      : line(enemy.taunts, 'kanpa', { s: target }) || `${SYSTEMS[target].name}が狙われている！`);
    const dsets = makeSets(pools[target], lvFor(target));
    const dl = dsets[await view.chooseSet(dsets, { s: target, mode: 'defense', rates: B().levelRate || [1, 1, 1] })];
    // 3問すべて答えてから、まとめて結果を出す（受けたダメージ → 反撃の順）
    const dmarks = [];
    let guarded = 0;
    let wrongs = 0;
    let counterSum = 0;
    let takenSum = 0;
    for (let i = 0; i < dl.length; i++) {
      const dq = pickAt(pools[target], dl[i]);
      const dok = await ask1(dq, `防御 ${i + 1}/${dl.length}：${SYSTEMS[target].name}`, 'c-' + target);
      dmarks.push(dok ? '○' : '×');
      if (dok) {
        guarded++;
        counterSum += attackPower(g, target) * levelRate(dq) * B().counterRate * SCALE;
      } else {
        wrongs++;
        takenSum += Math.max(B().minDamage, enemy.atk - defense(g)) * B().wrongDefenseRate * takenRate * TAKEN;
      }
    }
    view.clearKanpa();
    const dhead = `防御・${SYSTEMS[target].name}　${dmarks.join('')}`;
    if (wrongs > 0) {
      const dmg = Math.max(B().minDamage, Math.round(takenSum));
      const wasSafe = st.php / st.pmax >= 0.3;
      st.php = Math.max(0, st.php - dmg);
      // HPが3割を切ったら、心臓の音（画面のふちが赤く脈打つのは battle-view）
      if (wasSafe && st.php > 0 && st.php / st.pmax < 0.3) setTimeout(() => sound.se('heartbeat'), 400);
      sound.se('impact');
      effects.fx('redflash');
      effects.fx('shake');
      view.hitPlayer(dmg);
      view.update(st, g);
      await say(`${dhead}\n${wrongs}問まちがえた――${SYSTEMS[target].name}の紋が砕かれた！　${dmg}のダメージ`, '');
      if (st.php <= 0) return finish('lose');
      // ボスは、砕いた紋の力を喰らって、受けさせたダメージの分だけ体力を回復する（balance.json の bossHealRate）
      // 敵ごとに healRate を書けば、その敵だけ回復の倍率を変えられる
      const rate = enemy.healRate ?? B().bossHealRate ?? 0;
      const heal = enemy.boss ? Math.min(enemy.hp - st.ehp, Math.round(dmg * rate)) : 0;
      if (heal > 0) {
        st.ehp += heal;
        view.healEnemy(heal);
        view.update(st, g);
        await say(`${enemy.name}は、砕いた紋の力を喰らった……　体力が ${heal} 回復した`, '');
      }
    }
    if (guarded > 0) {
      const counter = Math.max(B().minDamage, Math.round(counterSum * dealtRate));
      st.ehp = Math.max(0, st.ehp - counter);
      sound.se('impact');
      view.hitEnemy(counter, false);
      view.update(st, g);
      await say(`${wrongs ? '' : dhead + '\n'}${guarded}問防いだ！　反撃で ${counter} のダメージ`, '');
      if (st.ehp <= 0) return finish('win');
    }
    if (guarded === dl.length) {
      st.streak = 0;
      await say(line(enemy.taunts, 'correct', { s: target }) || 'な……何だと！？');
    } else {
      st.streak++;
      if (guarded === 0 && (B().gobou || {}).resetOnWrong) { st.gobou.clear(); view.update(st, g); }
    }
    if (guarded > 0) await lightGobou(target);
  }

  async function finish(result) {
    view.update(st, g);
    if (result === 'win') {
      view.defeatEnemy();
      sound.se('awaken');
      const w = line(enemy.taunts, 'win', {});
      if (w) await say(w);
      await say(`${enemy.name}を祓った！`, '');
      if (partner) await say(partnerLine(partner, 'win'), partner.name);
    } else {
      const l = line(enemy.taunts, 'lose', {});
      if (l) await say(l);
      await say('……意識が、遠のいていく。', '');
    }
    await view.result(result, tally, g);
    return result;
  }
}

/** いちばん弱い系統（出せる問題があるものの中で）。看破で狙われる */
function weakestUsable(g, usable) {
  return [...usable].sort((a, b) => g.stats[a].lv - g.stats[b].lv || g.stats[a].exp - g.stats[b].exp)[0];
}
/**
 * 結界で通る系統を決める。敵に barrier.system があればそれ。
 * なければ、特異以外で、まだ五芒の紋が光っていない系統から選ぶ（苦手な術も使う場面をつくる）。
 */
function pickBarrier(g, st, bar) {
  if (bar.system && st.usable.includes(bar.system)) return bar.system;
  let list = st.usable.filter((k) => k !== g.tokui && !st.gobou.has(k));
  if (!list.length) list = st.usable.filter((k) => k !== g.tokui);
  if (!list.length) return null;
  return list[Math.floor(Math.random() * list.length)];
}
function strongest(g, usable) {
  return [...usable].sort((a, b) => g.stats[b].lv - g.stats[a].lv)[0];
}
