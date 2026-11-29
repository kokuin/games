// 物語ファイル（data/scenario/*.txt）を読み取って、場面ごとの命令の並びにする。
// 書き方の説明は docs/シナリオの書き方.md にある。

export const data = {
  scenes: {},   // 場面ID → { id, file, line, cmds: [...], next }
  order: [],    // 書かれた順の場面ID
  first: null,  // 最初の場面
  errors: [],   // 書き間違いの一覧（タイトル画面に表示する）
};

/** data/scenario/index.json に並んだファイルを順に読み込む */
export async function loadAll() {
  const list = await fetchJson('data/scenario/index.json');
  for (const file of list.files) {
    const res = await fetch('data/scenario/' + file, { cache: 'no-cache' });
    if (!res.ok) {
      data.errors.push(`${file}：ファイルが見つかりません`);
      continue;
    }
    parse(await res.text(), file);
  }
  data.first = data.order[0] || null;
}

export async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(path + ' が読めません（' + res.status + '）');
  return res.json();
}

const SIMPLE = ['bg', 'bgm', 'se', 'jump', 'save', 'dead', 'end', 'wait', 'fx', 'chapter', 'train', 'ending', 'speed'];

export function parse(text, file) {
  const lines = text.replace(/^﻿/, '').replace(/\r/g, '').split('\n');
  let cur = null;
  let choice = null;
  let prevInFile = null;
  const err = (ln, msg) => data.errors.push(`${file} ${ln}行目：${msg}`);

  for (let i = 0; i < lines.length; i++) {
    const ln = i + 1;
    const line = lines[i].trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;

    // 選択肢の行（@choice の直後の「- 」で始まる行）
    if (choice && /^[-－・]\s*/.test(line) && !line.startsWith('@')) {
      const opt = parseOption(line.replace(/^[-－・]\s*/, ''), ln, err);
      if (opt) choice.options.push(opt);
      continue;
    }
    if (choice && choice.options.length === 0) err(ln, '@choice の下に「- 」で始まる選択肢がありません');
    choice = null;

    if (line.startsWith('@') || line.startsWith('＠')) {
      const m = line.slice(1).match(/^(\S+)\s*(.*)$/);
      const cmd = m[1].toLowerCase();
      const arg = m[2].trim();

      if (cmd === 'scene') {
        if (!arg) { err(ln, '@scene に場面の名前がありません'); continue; }
        if (data.scenes[arg]) err(ln, `場面「${arg}」が2回出てきます`);
        cur = { id: arg, file, line: ln, cmds: [], next: null };
        data.scenes[arg] = cur;
        data.order.push(arg);
        if (prevInFile) prevInFile.next = arg;
        prevInFile = cur;
        continue;
      }
      if (!cur) { err(ln, '@scene より前に命令があります'); continue; }

      if (SIMPLE.includes(cmd)) {
        if (!arg && cmd !== 'end' && cmd !== 'train') err(ln, `@${cmd} のあとに名前や数字が必要です`);
        if (cmd === 'end') {
          // @end 表示する文 -> 次の場面（省略可） / ボタンの文字（省略可。書かなければ「次の章へ進む」）
          const mm = arg.match(/^(.*?)\s*(?:->|→)\s*(\S+)(?:\s*[\/／]\s*(.+))?$/);
          cur.cmds.push({ type: 'end', arg: mm ? mm[1] : arg, next: mm ? mm[2] : null, label: mm && mm[3] ? mm[3].trim() : null, ln });
        } else {
          cur.cmds.push({ type: cmd, arg, ln });
        }
      } else if (cmd === 'flag') {
        const ops = parseFlagOps(arg);
        if (!ops.length) err(ln, `@flag の書き方が読めません：${arg}`);
        cur.cmds.push({ type: 'flag', ops, ln });
      } else if (cmd === 'if') {
        const mm = arg.match(/^(.+?)\s*(?:->|→)\s*(\S+)$/);
        if (!mm) { err(ln, '@if は「@if 条件 -> 飛び先」と書きます'); continue; }
        cur.cmds.push({ type: 'if', cond: mm[1].trim(), target: mm[2], ln });
      } else if (cmd === 'choice') {
        choice = { type: 'choice', options: [], ln };
        cur.cmds.push(choice);
      } else if (cmd === 'quiz') {
        const mm = arg.match(/^(\S+)(?:\s*(?:->|→)\s*(\S+)\s*[\/／]\s*(\S+))?$/);
        if (!mm) { err(ln, '@quiz の書き方が読めません'); continue; }
        cur.cmds.push({ type: 'quiz', name: mm[1], ok: mm[2] || null, ng: mm[3] || null, ln });
      } else if (cmd === 'exam') {
        // @exam 部 問題数 合格数 -> 合格の場面 / 不合格の場面
        const mm = arg.match(/^(\d+)\s+(\d+)\s+(\d+)\s*(?:->|→)\s*(\S+)\s*[\/／]\s*(\S+)$/);
        if (!mm) { err(ln, '@exam は「@exam 部 問題数 合格数 -> 合格の場面 / 不合格の場面」と書きます'); continue; }
        cur.cmds.push({ type: 'exam', part: +mm[1], count: +mm[2], pass: +mm[3], ok: mm[4], ng: mm[5], ln });
      } else if (cmd === 'battle') {
        // @battle 敵のid　または　@battle 敵のid -> 勝ったとき / 負けたとき
        const mm = arg.match(/^(\S+)(?:\s*(?:->|→)\s*(\S+)(?:\s*[\/／]\s*(\S+))?)?$/);
        if (!mm) { err(ln, '@battle の書き方が読めません'); continue; }
        cur.cmds.push({ type: 'battle', name: mm[1], win: mm[2] || null, lose: mm[3] || null, ln });
      } else {
        err(ln, `知らない命令です：@${cmd}`);
      }
      continue;
    }

    if (!cur) { err(ln, '@scene より前に文章があります'); continue; }

    // セリフ「話者：本文」／ナレーション
    // 「レイ＠笑顔：本文」のように ＠ のあとに表情を書くと、その表情の絵を出す（data/characters.json）
    const mm = line.match(/^([^：]{1,20})：(.*)$/);
    let speaker = '';
    let body = line;
    let face = null;
    if (mm) {
      speaker = mm[1].trim();
      body = mm[2].trim();
      const fm = speaker.match(/^(.+?)[＠@](.+)$/);
      if (fm) { speaker = fm[1].trim(); face = fm[2].trim(); }
      if (speaker === 'ナレーション' || speaker === 'ナレ') speaker = '';
    }
    cur.cmds.push({ type: 'text', speaker, text: body, face, ln });
  }
}

function parseOption(s, ln, err) {
  const parts = s.split(/\s*[\/／]\s*/);
  const head = parts.shift().match(/^(.+?)\s*(?:->|→)\s*(\S+)$/);
  if (!head) {
    err(ln, '選択肢は「- 表示する文 -> 飛び先」と書きます');
    return null;
  }
  const opt = { label: head[1].trim(), target: head[2], ops: [], cond: null, ln };
  for (const p of parts) {
    const m = p.match(/^(flag|if)\s*[:：]\s*(.+)$/);
    if (!m) { err(ln, `選択肢のおまけが読めません：${p}`); continue; }
    if (m[1] === 'flag') opt.ops.push(...parseFlagOps(m[2]));
    else opt.cond = m[2].trim();
  }
  return opt;
}

/** 「勇気+1」「勇気-1」「ルート=レイ」を読む。空白や読点で複数書ける。 */
export function parseFlagOps(s) {
  const ops = [];
  for (const part of s.split(/[\s,、]+/).filter(Boolean)) {
    const m = part.match(/^(.+?)(\+|-|=)(.+)$/);
    if (!m) continue;
    const v = isNum(m[3]) ? Number(m[3]) : m[3];
    ops.push({ name: m[1], op: m[2], value: v });
  }
  return ops;
}

export function isNum(s) {
  return s !== '' && s != null && !isNaN(Number(s));
}

/** 読み込んだあとで、飛び先などが正しいかを確かめる */
export function validate({ deadIds, endingIds = [], quizNames, enemyExists, bgNames, bgmNames, seNames, fxNames }) {
  const has = (t) => !!data.scenes[t] || deadIds.includes(t);
  for (const sc of Object.values(data.scenes)) {
    const where = (c) => `${sc.file} ${c.ln}行目：`;
    for (const c of sc.cmds) {
      const bad = (msg) => data.errors.push(where(c) + msg);
      if ((c.type === 'jump') && !has(c.arg)) bad(`飛び先「${c.arg}」がありません`);
      if (c.type === 'if' && !has(c.target)) bad(`飛び先「${c.target}」がありません`);
      if (c.type === 'choice') c.options.forEach((o) => { if (!has(o.target)) bad(`選択肢の飛び先「${o.target}」がありません`); });
      if (c.type === 'dead' && !deadIds.includes(c.arg)) bad(`死亡「${c.arg}」が data/endings.json にありません`);
      if (c.type === 'bg' && !bgNames.includes(c.arg)) bad(`背景「${c.arg}」はありません`);
      if (c.type === 'bgm' && !bgmNames.includes(c.arg)) bad(`BGM「${c.arg}」はありません`);
      if (c.type === 'se' && !seNames.includes(c.arg)) bad(`効果音「${c.arg}」はありません`);
      if (c.type === 'fx' && !fxNames.includes(c.arg)) bad(`演出「${c.arg}」はありません`);
      if (c.type === 'wait' && !isNum(c.arg)) bad('@wait のあとはミリ秒の数字です');
      if (c.type === 'speed' && !['slow', 'normal'].includes(c.arg)) bad('@speed のあとは slow か normal です');
      if (c.type === 'end' && c.next && !has(c.next)) bad(`次の章の場面「${c.next}」がありません`);
      if (c.type === 'ending' && !endingIds.includes(c.arg)) bad(`エンディング「${c.arg}」が data/endings.json の endings にありません`);
      if (c.type === 'exam') {
        if (!has(c.ok)) bad(`飛び先「${c.ok}」がありません`);
        if (!has(c.ng)) bad(`飛び先「${c.ng}」がありません`);
      }
      if (c.type === 'battle') {
        if (!enemyExists(c.name)) bad(`敵「${c.name}」が data/enemies.json にありません`);
        if (c.win && !has(c.win)) bad(`飛び先「${c.win}」がありません`);
        if (c.lose && !has(c.lose)) bad(`飛び先「${c.lose}」がありません`);
      }
      if (c.type === 'quiz') {
        if (!quizNames(c.name)) bad(`クイズ「${c.name}」がありません`);
        if (c.ok && !has(c.ok)) bad(`飛び先「${c.ok}」がありません`);
        if (c.ng && !has(c.ng)) bad(`飛び先「${c.ng}」がありません`);
      }
    }
  }
}
