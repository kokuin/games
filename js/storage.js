// ブラウザの保存領域（localStorage）の読み書き。
// 保存できない環境（プライベートモード等）でもゲームが止まらないようにする。

const PREFIX = 'kokuin.';

export function load(key, fallback = null) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch (e) {
    console.warn('読み込みに失敗:', key, e);
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn('保存に失敗:', key, e);
    return false;
  }
}

export function remove(key) {
  try { localStorage.removeItem(PREFIX + key); } catch (e) { /* 何もしない */ }
}
