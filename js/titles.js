// 称号：条件（data/titles.json）を満たすと手に入る。全セーブ共通（profile.titles）。
// 好きな称号を1つ選ぶと（profile.titleSel）、名前の横に付く。
import { fetchJson } from './scenario.js';
import { SYSTEM_KEYS } from './state.js';
import * as profile from './profile.js';
import * as growth from './growth.js';
import * as dead from './dead.js';
import * as daily from './daily.js';
import * as mastery from './mastery.js';
import { toast } from './ui.js';

let list = [];

export async function loadAll() {
  try {
    list = (await fetchJson('data/titles.json')).titles || [];
  } catch (e) {
    console.warn('data/titles.json が読めません', e);
  }
}

export function all() {
  return list;
}

function owned() {
  const p = profile.get();
  p.titles ||= [];
  return p.titles;
}
export function has(id) {
  return owned().includes(id);
}

/** いま付けている称号の名前（なければ空） */
export function selectedName() {
  const id = profile.get().titleSel;
  const t = list.find((x) => x.id === id);
  return t && has(id) ? t.name : '';
}
export function select(id) {
  profile.get().titleSel = id;
  profile.save();
}

function metrics(g) {
  const p = profile.get();
  let okTotal = 0;
  for (const h of Object.values(g.history || {})) okTotal += h.ok || 0;
  const ds = daily.status();
  const mu = mastery.masteredUnits(g);
  const seen = g.endingsSeen || [];
  return {
    streak: Math.max(ds.best || 0, ds.streak || 0),
    dailyTotal: ds.total || 0,
    baseLv: growth.baseLevel(g),
    sys: Object.fromEntries(SYSTEM_KEYS.map((k) => [k, g.stats[k].lv])),
    okTotal,
    mastered: mu.mastered,
    masteredAll: mu.total > 0 && mu.mastered === mu.total,
    deaths: Object.keys(g.deathBook || {}).length,
    deathsAll: dead.ids().every((id) => (g.deathBook || {})[id]),
    seen,
    endingsAll: dead.endingIds().every((id) => seen.includes(id)),
    cleanClear: !!p.cleanClear,
  };
}

function met(c, m) {
  switch (c.type) {
    case 'streak': return m.streak >= c.min;
    case 'dailyTotal': return m.dailyTotal >= c.min;
    case 'baseLv': return m.baseLv >= c.min;
    case 'sysLv': return (m.sys[c.sys] || 0) >= c.min;
    case 'okTotal': return m.okTotal >= c.min;
    case 'mastered': return m.mastered >= c.min;
    case 'masteredAll': return m.masteredAll;
    case 'deaths': return m.deaths >= c.min;
    case 'deathsAll': return m.deathsAll;
    case 'ending': return m.seen.includes(c.id);
    case 'endingsAll': return m.endingsAll;
    case 'cleanClear': return m.cleanClear;
    default: return false;
  }
}

/** 条件を満たした称号を手に入れる。新しく手に入れたものを知らせて返す */
export function check(g) {
  if (!g || !list.length) return [];
  const m = metrics(g);
  const got = [];
  for (const t of list) {
    if (!has(t.id) && met(t.cond || {}, m)) {
      owned().push(t.id);
      got.push(t);
    }
  }
  if (got.length) {
    profile.save();
    got.forEach((t, i) => setTimeout(() => toast(`称号「${t.name}」を手に入れた`), 400 + i * 1800));
  }
  return got;
}
