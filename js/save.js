// セーブ3枠と、セーブデータの書き出し・読み込み（コピーできる文字列）。
import { S, SYSTEMS, SAVE_VERSION, deepCopy, system, setReadAll, saveSettings, fullName } from './state.js';
import * as storage from './storage.js';
import * as profile from './profile.js';
import * as sound from './sound.js';
import { apply as applySettings } from './settings.js';
import { $, openOverlay, closeOverlay, confirm, dialog, toast, escapeHtml } from './ui.js';

const SLOTS = [1, 2, 3];
const EXPORT_PREFIX = 'KOKUIN1:';

let mode = 'load';
let onLoaded = () => {};
let onTrain = () => {};

export function init({ onLoad, onTrainSlot }) {
  onLoaded = onLoad;
  onTrain = onTrainSlot;
  document.querySelector('#ov-slots [data-act="export"]').addEventListener('click', openExport);
  document.querySelector('#ov-slots [data-act="import"]').addEventListener('click', openImport);
}

export function readSlot(n) {
  const d = storage.load('slot' + n, null);
  return d && d.state ? d : null;
}

export function hasAnySave() {
  return SLOTS.some((n) => readSlot(n)) || !!readSlot('auto');
}

const label = (n) => (n === 'auto' ? '自動記録' : `記録 ${n}`);

/**
 * 自動記録：結界・章の始まり・選択・戦闘のあと、アプリを閉じたり別のアプリに切りかえたとき、
 * 「更新する」を押したときに、いまの進み具合を自動で残す（セーブ3枠とは別の枠）。
 */
export function writeAuto() {
  const g = S.game;
  if (!g || !g.pos || !g.pos.scene || !g.names || !g.names.hero) return false;
  return writeSlot('auto');
}

/** セーブ／ロードの枠を開く。mode は 'save'・'load'・'train'（修行する記録を選ぶ） */
export function openSlots(m) {
  mode = m;
  $('#slots-head').textContent = { save: 'セーブ', load: 'ロード', train: '修行する記録を選ぶ' }[m];
  // 書き出し・読み込みはタイトルの「つづきから」で出す
  $('#slots-transfer').hidden = m !== 'load';
  render();
  openOverlay('slots');
}

/** いまのゲームを記録 n に保存する（修行の自動保存などで使う） */
export function writeSlot(n) {
  if (!n) return false;
  profile.save();
  return storage.save('slot' + n, { version: SAVE_VERSION, savedAt: Date.now(), state: deepCopy(S.game) });
}

function fmtDate(ts) {
  const d = new Date(ts);
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function render() {
  const box = $('#slots-list');
  box.innerHTML = '';
  // 自動記録は、ロードと修行のときだけ、いちばん上に出す
  const list = mode === 'save' ? SLOTS : (readSlot('auto') ? ['auto', ...SLOTS] : SLOTS);
  for (const n of list) {
    const d = readSlot(n);
    const b = document.createElement('button');
    b.className = 'slot' + (d ? '' : ' empty');
    if (d) {
      const tk = d.state.tokui ? `｜特異：${SYSTEMS[d.state.tokui].name}` : '';
      b.innerHTML =
        `<span class="slot-date">${fmtDate(d.savedAt)}</span><span class="slot-no">${label(n)}</span>` +
        `<div class="slot-info">${escapeHtml(d.state.chapter || '')}｜${escapeHtml(fullName(d.state, 'hero'))}${escapeHtml(tk)}</div>` +
        `<div class="slot-snip">${escapeHtml(d.state.lastText || '')}</div>`;
    } else {
      b.innerHTML = `<span class="slot-no">記録 ${n}</span><div class="slot-info">― 空き ―</div>`;
    }
    b.addEventListener('click', () => (mode === 'save' ? doSave(n, d) : mode === 'train' ? doTrain(n, d) : doLoad(n, d)));
    box.appendChild(b);
  }
}

async function doSave(n, existing) {
  sound.se('select');
  if (existing && !(await confirm(`記録 ${n} に上書きしますか？`))) return;
  const ok = writeSlot(n);
  if (ok) {
    S.slot = n;
    sound.se('barrier');
    toast(`記録 ${n} にセーブしました`);
    render();
  } else {
    dialog('セーブできませんでした。\nブラウザの保存領域が使えない状態かもしれません。');
  }
}

async function doLoad(n, d) {
  if (!d) return;
  sound.se('select');
  const inGame = $('#screen-novel').classList.contains('active');
  if (inGame && !(await confirm(`${label(n)} をロードしますか？\n今の進み具合は消えます。`))) return;
  S.game = profile.bind(upgrade(deepCopy(d.state)));
  S.slot = n;
  closeOverlay('slots');
  closeOverlay('menu');
  onLoaded();
}

async function doTrain(n, d) {
  sound.se('select');
  if (!d) {
    toast('空きの枠です');
    return;
  }
  S.game = profile.bind(upgrade(deepCopy(d.state)));
  S.slot = n;
  closeOverlay('slots');
  onTrain(n);
}

/** 古いセーブデータに足りない項目を補う（今後の段階でデータが増えたとき用） */
function upgrade(st) {
  st.flags ||= {};
  st.deathBook ||= {};
  st.deathCountAt ||= {};
  st.curses ||= [];
  st.history ||= {};
  st.endingsSeen ||= [];
  st.view ||= { bg: 'black', bgm: 'stop' };
  st.version = SAVE_VERSION;
  return st;
}

// ----- 書き出し・読み込み -----

function toBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
function fromBase64(b64) {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function openExport() {
  sound.se('select');
  const payload = {
    v: 2,
    slots: SLOTS.map((n) => readSlot(n)),
    auto: readSlot('auto'),
    profile: profile.get(), // 全セーブ共通の強さ
    read: [...system.read],
    settings: system.settings,
  };
  const text = EXPORT_PREFIX + toBase64(JSON.stringify(payload));
  $('#transfer-head').textContent = '書き出し';
  $('#transfer-lead').textContent = 'セーブ3枠と、強さ（刻印Lvなど）をまとめた文字列です。コピーして、メモなどに保存しておいてください。';
  const ta = $('#transfer-text');
  ta.value = text;
  ta.readOnly = true;
  $('#transfer-msg').textContent = '';
  const go = $('#transfer-go');
  go.textContent = 'コピーする';
  go.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast('コピーしました');
    } catch (e) {
      ta.focus();
      ta.select();
      $('#transfer-msg').textContent = '自動でコピーできませんでした。文字列を長押ししてコピーしてください。';
    }
  };
  openOverlay('transfer');
}

function openImport() {
  sound.se('select');
  $('#transfer-head').textContent = '読み込み';
  $('#transfer-lead').textContent = '書き出した文字列を貼り付けて「読み込む」を押してください。';
  const ta = $('#transfer-text');
  ta.value = '';
  ta.readOnly = false;
  $('#transfer-msg').textContent = '';
  const go = $('#transfer-go');
  go.textContent = '読み込む';
  go.onclick = async () => {
    sound.se('select');
    let payload;
    try {
      const raw = ta.value.trim().replace(/\s+/g, '');
      if (!raw.startsWith(EXPORT_PREFIX)) throw new Error('prefix');
      payload = JSON.parse(fromBase64(raw.slice(EXPORT_PREFIX.length)));
      if (!payload || !Array.isArray(payload.slots)) throw new Error('shape');
    } catch (e) {
      $('#transfer-msg').textContent = '文字列が正しくありません。書き出した文字列を、最初から最後まで全部貼り付けてください。';
      return;
    }
    if (!(await confirm('今のセーブ3枠が、読み込んだデータで\nすべて置き換わります。よろしいですか？', '置き換える', 'やめる'))) return;
    SLOTS.forEach((n, i) => {
      const d = payload.slots[i];
      if (d && d.state) storage.save('slot' + n, d);
      else storage.remove('slot' + n);
    });
    // 強さ：書き出しに入っていればそれを使い、古い書き出しなら読み込んだセーブから作り直す
    profile.replace(payload.profile || null);
    if (payload.auto && payload.auto.state) storage.save('slotauto', payload.auto);
    else storage.remove('slotauto');
    if (Array.isArray(payload.read)) setReadAll(payload.read);
    if (payload.settings) {
      Object.assign(system.settings, payload.settings);
      saveSettings();
      applySettings();
    }
    closeOverlay('transfer');
    render();
    toast('読み込みました');
  };
  openOverlay('transfer');
  ta.focus();
}
