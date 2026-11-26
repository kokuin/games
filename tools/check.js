// 問題チェック画面：親が問題を1問ずつ見て「OK」「要修正」を記録する。
import { SYSTEMS } from '../js/state.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TYPE = { choice: '4択', input: '入力', order: '並べ替え' };

let all = [];
let serverOk = false;

async function load() {
  const idx = await (await fetch('../data/questions/index.json', { cache: 'no-store' })).json();
  for (const file of idx.files) {
    const list = await (await fetch('../data/questions/' + file, { cache: 'no-store' })).json();
    for (const q of list) all.push({ ...q, file });
  }
  try {
    serverOk = (await fetch('/api/ping', { cache: 'no-store' })).ok;
  } catch (e) {
    serverOk = false;
  }
  $('#server-warn').hidden = serverOk;
}

const statusOf = (q) => (q.checked ? 'ok' : q.note ? 'fix' : 'todo');

function fillFilters() {
  const subj = $('#f-subject');
  subj.innerHTML = '<option value="">すべて</option>' +
    Object.entries(SYSTEMS).map(([k, v]) => `<option value="${k}">${v.subject}（${v.name}）</option>`).join('');
  fillUnits();
}

function fillUnits() {
  const s = $('#f-subject').value;
  const units = [];
  for (const q of all) if ((!s || q.subject === s) && !units.includes(q.unit)) units.push(q.unit);
  $('#f-unit').innerHTML = '<option value="">すべて</option>' + units.map((u) => `<option>${esc(u)}</option>`).join('');
}

function progress() {
  const ok = all.filter((q) => q.checked).length;
  const fix = all.filter((q) => !q.checked && q.note).length;
  $('#progress').textContent = `確認済み ${ok} / ${all.length} 問　（要修正 ${fix} 問）`;
}

function render() {
  const s = $('#f-subject').value;
  const u = $('#f-unit').value;
  const st = $('#f-status').value;
  const list = all.filter((q) => (!s || q.subject === s) && (!u || q.unit === u) && (st === 'all' || statusOf(q) === st));
  $('#list').innerHTML = '';
  list.forEach((q) => $('#list').appendChild(card(q)));
  $('#empty').hidden = list.length > 0;
  progress();
}

function body(q) {
  let h = `<p class="q">${esc(q.question)}</p>`;
  if (q.type === 'choice') {
    const ans = Array.isArray(q.answer) ? q.answer : [q.answer];
    h += '<ul class="choices">' + q.choices.map((c) => `<li class="${ans.includes(c) ? 'correct' : ''}">${esc(c)}</li>`).join('') + '</ul>';
  } else if (q.type === 'order') {
    h += `<p class="answer">並べる語：${q.choices.map(esc).join('　/　')}</p>`;
    h += `<p class="answer">正解の順：<b>${esc(q.answer.join(' '))}</b></p>`;
  } else {
    const ans = Array.isArray(q.answer) ? q.answer : [q.answer];
    h += `<p class="answer">正解：<b>${esc(ans[0])}</b>${ans.length > 1 ? `　（これも正解：${ans.slice(1).map(esc).join('、')}）` : ''}</p>`;
  }
  if (q.explanation) h += `<p class="expl">解説：${esc(q.explanation)}</p>`;
  if (q.note) h += `<p class="note">要修正メモ：${esc(q.note)}</p>`;
  return h;
}

function card(q) {
  const el = document.createElement('article');
  const draw = () => {
    const st = statusOf(q);
    el.className = 'card ' + st;
    el.innerHTML =
      `<div class="meta"><span class="id">${esc(q.id)}</span><span>${esc(SYSTEMS[q.subject]?.subject)}｜${esc(q.unit)}</span>` +
      `<span>難易度 ${q.level}</span><span>${TYPE[q.type] || q.type}</span>` +
      `<span class="state ${st}">${st === 'ok' ? '確認済み' : st === 'fix' ? '要修正' : '未確認'}</span></div>` +
      body(q) +
      `<div class="btns"><button class="ok" data-k="ok">OK（正しい）</button><button class="fix" data-k="fix">要修正</button>` +
      `<button data-k="reset">未確認に戻す</button></div>`;
    el.querySelectorAll('button').forEach((b) => { b.disabled = !serverOk; });
    // 保存には少し時間がかかるので、押したらすぐ「保存中…」と出す
    const act = (status, note) => {
      el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      el.querySelector('.state').textContent = '保存中…';
      send(q, status, note).then(draw);
    };
    el.querySelector('[data-k="ok"]').onclick = () => act('ok');
    el.querySelector('[data-k="reset"]').onclick = () => act('reset');
    el.querySelector('[data-k="fix"]').onclick = () => {
      if (el.querySelector('textarea')) return;
      const ta = document.createElement('textarea');
      ta.placeholder = 'どこがおかしいか書いてください（例：選択肢に正解が2つある）';
      ta.value = q.note || '';
      const save = document.createElement('button');
      save.className = 'fix';
      save.textContent = 'メモを保存';
      save.onclick = () => {
        if (!ta.value.trim()) { ta.focus(); return; }
        act('fix', ta.value.trim());
      };
      el.append(ta, save);
      ta.focus();
    };
  };
  draw();
  return el;
}

async function send(q, status, note = '') {
  try {
    const res = await fetch('/api/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: q.file, id: q.id, status, note }),
    });
    const r = await res.json();
    if (!res.ok) throw new Error(r.error || res.status);
    q.checked = r.checked;
    if (r.note) q.note = r.note; else delete q.note;
  } catch (e) {
    alert('保存できませんでした：' + e.message);
  }
  progress();
}

await load();
fillFilters();
$('#f-subject').onchange = () => { fillUnits(); render(); };
$('#f-unit').onchange = render;
$('#f-status').onchange = render;
render();
