// 問題データの読み込み・絞り込み・正誤判定。
// 適性診断・修行・バトルのすべてで使う。問題そのものは data/questions/ にある。

export const bank = { all: [], byId: {} };
let partNames = {};

/** 部の名前（data/parts.json） */
export function partName(p) {
  return partNames[p] || `第${p}部`;
}

export async function loadAll() {
  try {
    const r = await fetch('data/parts.json', { cache: 'no-cache' });
    if (r.ok) partNames = await r.json();
  } catch (e) { /* 名前がなくても動く */ }
  const res = await fetch('data/questions/index.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('data/questions/index.json が読めません');
  const idx = await res.json();
  for (const file of idx.files) {
    try {
      const r = await fetch('data/questions/' + file, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      const list = await r.json();
      for (const q of list) {
        if (bank.byId[q.id]) console.warn('問題IDが重複しています:', q.id);
        q.file = file;
        bank.all.push(q);
        bank.byId[q.id] = q;
      }
    } catch (e) {
      console.error('問題ファイルが読めません:', file, e);
    }
  }
}

/**
 * 条件に合う問題を返す。
 * { subject, unit, part, checkedOnly } のうち、指定したものだけで絞りこむ。
 * 本編（修行・バトル）では checkedOnly: true（親が確認した問題だけ）を使う。
 */
export function filter({ subject, unit, part, checkedOnly = true } = {}) {
  return bank.all.filter((q) =>
    (!subject || q.subject === subject) &&
    (!unit || q.unit === unit) &&
    (part == null || q.part === part) &&
    (!checkedOnly || q.checked === true));
}

/** 系統ごとの単元の一覧（書かれた順） */
export function units(subject, opts = {}) {
  const seen = [];
  for (const q of filter({ subject, ...opts })) if (!seen.includes(q.unit)) seen.push(q.unit);
  return seen;
}

/** 全角・半角、大文字・小文字、空白の違いは同じとみなす */
export function normalize(s) {
  return String(s).normalize('NFKC').toLowerCase().replace(/\s+/g, '').replace(/[。．.]$/, '');
}

export function isCorrect(q, given) {
  if (q.type === 'order') {
    const ans = Array.isArray(q.answer) ? q.answer : String(q.answer).split(/\s+/);
    return normalize(given.join(' ')) === normalize(ans.join(' '));
  }
  const answers = Array.isArray(q.answer) ? q.answer : [q.answer];
  if (q.type === 'input') return answers.some((a) => normalize(a) === normalize(given));
  return answers.includes(given);
}

/** 正解として画面に出す文字 */
export function answerText(q) {
  if (q.type === 'order') return (Array.isArray(q.answer) ? q.answer : [q.answer]).join(' ');
  return Array.isArray(q.answer) ? q.answer[0] : q.answer;
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
