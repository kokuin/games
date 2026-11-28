// 答えたあとの共通処理（修行とバトルで使う）：
// 経験値と刻印Lv、解答の記録、忘却の呪い、以前正解した問題を間違えたときの強い演出。
import { SYSTEMS } from './state.js';
import * as sound from './sound.js';
import * as effects from './effects.js';
import * as growth from './growth.js';
import * as profile from './profile.js';

/** 集計用の入れ物 */
export function newTally() {
  return { ok: 0, total: 0, exp: {}, ups: [], cursed: 0, lifted: 0, forgot: 0 };
}

/**
 * quiz.ask の onAnswer に渡す処理。結果欄に足す文などを返す。
 * tally に結果を集計する。
 */
export function process(g, q, ok, tally) {
  const r = growth.record(g, q, ok);
  const name = SYSTEMS[q.subject].name;
  let html = '';
  let silent = false;
  let wait = 500;
  tally.total++;
  if (ok) {
    tally.ok++;
    const { exp: e, note } = growth.expGain(g, q, r);
    const lv = growth.addExp(g, q.subject, e);
    tally.exp[q.subject] = (tally.exp[q.subject] || 0) + e;
    html += `<p class="q-gain c-${q.subject}">＋${e} 経験値${g.tokui === q.subject ? '（特異）' : ''}` +
      (note ? `<small class="q-gain-note">${note}</small>` : '') + `</p>`;
    if (lv.after > lv.before) {
      tally.ups.push({ s: q.subject, lv: lv.after });
      html += `<p class="q-levelup c-${q.subject}">刻印Lv UP！　${name} Lv ${lv.after}</p>`;
      setTimeout(() => sound.se('levelup'), 250);
    }
    if (r.lifted) {
      tally.lifted++;
      html += `<p class="q-lift">忘却の呪いが解けた</p>`;
    }
  } else if (r.forgotten) {
    // 以前は正解していた問題を間違えた：強めの演出
    tally.forgot++;
    if (r.cursed) tally.cursed++;
    effects.forget();
    sound.se('forget');
    silent = true;
    wait = 2300;
    html += `<p class="q-forgot">……覚えていたはずの知識が、喰われた。<br>忘却の呪いが刻まれた。</p>`;
  } else if (r.cursed) {
    tally.cursed++;
    html += `<p class="q-curse">忘却の呪いが刻まれた<small>修行で正解すると解ける</small></p>`;
  }
  profile.save(); // 強さは全セーブ共通なので、答えるたびに残す
  return { html, silent, wait };
}

/** 集計を「得た経験値・Lvアップ」の文にする（結果画面用） */
export function summaryHtml(g, tally) {
  const expRows = Object.entries(tally.exp).map(([k, e]) =>
    `<p class="c-${k}">${SYSTEMS[k].name}　＋${e}　（Lv ${g.stats[k].lv}）</p>`).join('');
  const ups = tally.ups.length
    ? `<p class="tr-up">刻印Lv UP：${tally.ups.map((u) => `${SYSTEMS[u.s].name} Lv${u.lv}`).join('、')}</p>` : '';
  return (expRows || '<p class="tr-dim">経験値は得られなかった……</p>') + ups +
    (tally.forgot ? `<p class="tr-bad">忘れていた問題：${tally.forgot}問</p>` : '') +
    (tally.cursed ? `<p class="tr-bad">新たな忘却の呪い：${tally.cursed}</p>` : '') +
    (tally.lifted ? `<p class="tr-good">解けた呪い：${tally.lifted}</p>` : '');
}
