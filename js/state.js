// ゲームの状態（セーブされる中身）と、端末ごとの設定・既読情報。
import * as storage from './storage.js';

// 5系統。key は問題データの subject と同じ。
export const SYSTEMS = {
  eng:  { name: '詠唱術', subject: '英語' },
  math: { name: '演算術', subject: '数学' },
  sci:  { name: '錬成術', subject: '理科' },
  soc:  { name: '記録術', subject: '社会' },
  jpn:  { name: '言霊術', subject: '国語' },
};
export const SYSTEM_KEYS = Object.keys(SYSTEMS);

export const SAVE_VERSION = 1;

/** 新しいゲームのデータ。段階2以降で使う項目も「入れ物」だけ用意しておく。 */
export function newGame() {
  const stats = {};
  for (const k of SYSTEM_KEYS) stats[k] = { lv: 1, exp: 0 };
  return {
    version: SAVE_VERSION,
    names: { hero: '', rival: '' },
    // 名前は1周クリアまで変更不可。seasonsCleared が season に追いついたら付け直せる。
    season: 1,
    seasonsCleared: 0,
    chapter: '序章',
    pos: { scene: null, index: 0 },
    view: { bg: 'black', bgm: 'stop' },
    flags: {},
    tokui: null,            // 特異系統（eng など）
    stats,                  // 5系統の刻印Lvと経験値（段階2で増える）
    curses: [],             // 忘却の呪い＝間違えた問題のID（修行で正解すると消える）
    history: {},            // 問題ごとの解答記録 { 問題ID: { ok: 正解数, ng: 不正解数, last } }
    deathBook: {},          // 死亡図鑑 { 死亡ID: 回数 }
    deathCountAt: {},       // 結界ごとの死亡回数（救済ヒント用・段階2）
    endingsSeen: [],        // エンディング図鑑（段階4以降）
    barrier: null,          // 直前の結界 { id, name, pos, flags, tokui, view }
    lastText: '',           // セーブ枠に表示する、最後に読んだ文
  };
}

/** 2周目を始めるときだけ名前を付け直せる（段階1では使わない） */
export function canRename(g) {
  return g.seasonsCleared >= g.season;
}

// いま遊んでいるゲーム
// slot：いまのゲームを読みこんだ／保存したセーブ枠の番号（修行の自動保存に使う）
export const S = { game: null, slot: null };

// ----- 端末ごとの設定と既読（セーブ枠とは別に保存） -----
const DEFAULT_SETTINGS = { textSpeed: 'normal', bgm: 60, se: 80, mute: false };

export const system = {
  settings: { ...DEFAULT_SETTINGS, ...(storage.load('settings', {}) || {}) },
  read: new Set(storage.load('read', []) || []),
};

export function saveSettings() {
  storage.save('settings', system.settings);
}

let readTimer = null;
export function markRead(key) {
  if (system.read.has(key)) return;
  system.read.add(key);
  clearTimeout(readTimer);
  readTimer = setTimeout(() => storage.save('read', [...system.read]), 500);
}

export function setReadAll(list) {
  system.read = new Set(list || []);
  storage.save('read', [...system.read]);
}

/**
 * 名前の置きかえ。{主人公} {ライバル} は下の名前、{主人公の苗字} {ライバルの苗字} は苗字。
 * 苗字がない（前の版のセーブ）ときは、苗字のところにも下の名前を使う。
 */
export function nameVars(g = S.game) {
  const n = (g && g.names) || {};
  return {
    '{主人公の苗字}': n.heroFamily || n.hero || '？？？',
    '{ライバルの苗字}': n.rivalFamily || n.rival || '？？？',
    '{主人公}': n.hero || '？？？',
    '{ライバル}': n.rival || '？？？',
  };
}
export function fillNames(s, g = S.game) {
  let t = String(s == null ? '' : s);
  for (const [k, v] of Object.entries(nameVars(g))) t = t.replaceAll(k, v);
  return t;
}
/** 画面に出すフルネーム（苗字 名前）。who は 'hero' か 'rival' */
export function fullName(g, who) {
  const n = (g && g.names) || {};
  const fam = who === 'hero' ? n.heroFamily : n.rivalFamily;
  const given = who === 'hero' ? n.hero : n.rival;
  return [fam, given].filter(Boolean).join(' ');
}

export function deepCopy(o) {
  return JSON.parse(JSON.stringify(o));
}
