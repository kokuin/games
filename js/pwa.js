// ホーム画面から遊ぶ（PWA）ための準備：オフライン用の仕組み（sw.js）を動かし、
// 新しい版が公開されたら「更新があります」と知らせる。
//
// https で公開したときだけ動かす（パソコンでの開発中に古いファイルが残らないように）。
// パソコンで試すときは、アドレスの最後に ?sw=1 を付ける。

export function init() {
  if (!('serviceWorker' in navigator)) return;
  const force = new URLSearchParams(location.search).has('sw');
  if (location.protocol !== 'https:' && !force) return;

  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (worker) => {
      if (!worker || !navigator.serviceWorker.controller) return; // はじめての読み込みでは出さない
      showBanner(() => worker.postMessage('skipWaiting'));
    };
    if (reg.waiting) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
    // アプリに戻ってきたときに、新しい版がないか確かめる
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
    });
  }).catch((e) => console.warn('オフライン用の仕組みを登録できませんでした', e));

  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  });
}

function showBanner(onUpdate) {
  if (document.getElementById('update-banner')) return;
  const b = document.createElement('div');
  b.id = 'update-banner';
  b.className = 'update-banner';
  b.innerHTML = '<span>新しい版があります</span><button class="btn small primary">更新する</button>';
  b.querySelector('button').addEventListener('click', () => {
    b.querySelector('button').disabled = true;
    b.querySelector('span').textContent = '更新しています……';
    // 更新で読みこみ直す前に、いまの進み具合を自動記録に残す
    document.dispatchEvent(new Event('kokuin-save-now'));
    onUpdate();
  });
  document.getElementById('app').appendChild(b);
}
