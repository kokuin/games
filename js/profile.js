// 全セーブ共通の「強さ」：5系統の刻印Lvと経験値、問題ごとの解答の記録、忘却の呪い、死亡図鑑、見たエンディング。
// どのセーブ枠で遊んでも、はじめからでも、強くなった分はここに残って引き継がれる。
// 物語の進み具合・フラグ・名前・特異は、これまでどおりセーブ枠ごと。
import * as storage from './storage.js';
import { SYSTEM_KEYS } from './state.js';

const KEY = 'profile';
const SLOTS = [1, 2, 3];
export const SHARED = ['stats', 'history', 'curses', 'deathBook', 'endingsSeen'];

let prof = null;

function empty() {
  const stats = {};
  for (const k of SYSTEM_KEYS) stats[k] = { lv: 1, exp: 0 };
  return { version: 1, stats, history: {}, curses: [], deathBook: {}, endingsSeen: [] };
}

function normalize(p) {
  const e = empty();
  p = p && typeof p === 'object' ? p : e;
  p.stats ||= e.stats;
  for (const k of SYSTEM_KEYS) p.stats[k] ||= { lv: 1, exp: 0 };
  p.history ||= {};
  p.curses ||= [];
  p.deathBook ||= {};
  p.endingsSeen ||= [];
  return p;
}

const totalLv = (st) => SYSTEM_KEYS.reduce((s, k) => s + ((st.stats && st.stats[k] && st.stats[k].lv) || 1), 0);

/**
 * いくつかのセーブの中身から、共通の強さを1つ作る（はじめて共通にするときと、古い書き出しを読み込んだとき）。
 * 刻印Lvは系統ごとにいちばん強いもの、記録と死亡図鑑は多いほう、呪いはいちばん進んだセーブのもの。
 */
export function fromStates(states) {
  const p = empty();
  const list = states.filter((s) => s && s.stats);
  for (const st of list) {
    for (const k of SYSTEM_KEYS) {
      const a = p.stats[k], b = st.stats[k];
      if (b && (b.lv > a.lv || (b.lv === a.lv && b.exp > a.exp))) p.stats[k] = { lv: b.lv, exp: b.exp };
    }
    for (const [id, h] of Object.entries(st.history || {})) {
      const c = p.history[id];
      if (!c) { p.history[id] = { ...h }; continue; }
      const later = (h.ok || 0) + (h.ng || 0) > (c.ok || 0) + (c.ng || 0);
      p.history[id] = {
        ok: Math.max(c.ok || 0, h.ok || 0),
        ng: Math.max(c.ng || 0, h.ng || 0),
        last: later ? h.last : c.last,
        ...((c.okAt || h.okAt) ? { okAt: Math.max(c.okAt || 0, h.okAt || 0) } : {}),
      };
    }
    for (const [id, n] of Object.entries(st.deathBook || {})) p.deathBook[id] = Math.max(p.deathBook[id] || 0, n);
    for (const id of st.endingsSeen || []) if (!p.endingsSeen.includes(id)) p.endingsSeen.push(id);
  }
  if (list.length) {
    const top = [...list].sort((a, b) => totalLv(b) - totalLv(a))[0];
    p.curses = [...(top.curses || [])];
  }
  return p;
}

function slotStates() {
  return SLOTS.map((n) => storage.load('slot' + n, null)).filter((d) => d && d.state).map((d) => d.state);
}

/** 起動時に読みこむ。まだ共通の強さがなければ、今あるセーブ3枠から作る */
export function load() {
  const saved = storage.load(KEY, null);
  prof = normalize(saved || fromStates(slotStates()));
  if (!saved) save();
  return prof;
}

export function get() {
  if (!prof) load();
  return prof;
}

export function save() {
  if (prof) storage.save(KEY, prof);
}

/** ゲームの状態に、共通の強さをつなぐ（同じものを指すので、増えた分はそのまま共通に残る） */
export function bind(g) {
  const p = get();
  for (const k of SHARED) g[k] = p[k];
  return g;
}

/** 読み込んだデータで置きかえる（書き出しの読み込み用）。p がなければ、今のセーブ3枠から作り直す */
export function replace(p) {
  prof = normalize(p || fromStates(slotStates()));
  save();
}
