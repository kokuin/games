// オフライン用の仕組み（サービスワーカー）。
// 一度開いたら、ゲームのファイルを端末に保存しておき、電波がなくても遊べるようにする。
// 下の VERSION と FILES は tools/build_sw.py が自動で書きかえる（手で直さない）。

// BUILD:START
const VERSION = '4e744e4b0b';
const FILES = [
  "./",
  "./assets/characters/haibara.webp",
  "./assets/characters/haibara_boss.webp",
  "./assets/characters/hero.webp",
  "./assets/characters/hero_awaken.webp",
  "./assets/characters/kaname.webp",
  "./assets/characters/rei.webp",
  "./assets/characters/rival.webp",
  "./assets/characters/shiori.webp",
  "./assets/characters/title.webp",
  "./assets/enemies/e01.webp",
  "./assets/enemies/e02.webp",
  "./assets/enemies/e03.webp",
  "./assets/enemies/e04.webp",
  "./assets/enemies/e05.webp",
  "./assets/enemies/e06.webp",
  "./assets/enemies/e07.webp",
  "./assets/enemies/e08.webp",
  "./assets/enemies/e09.webp",
  "./assets/enemies/e10.webp",
  "./assets/enemies/e11.webp",
  "./assets/enemies/e12.webp",
  "./assets/enemies/e13.webp",
  "./assets/enemies/e14.webp",
  "./assets/enemies/e15.webp",
  "./assets/enemies/e16.webp",
  "./assets/enemies/e17.webp",
  "./assets/enemies/e18.webp",
  "./assets/enemies/e19.webp",
  "./assets/enemies/e20.webp",
  "./assets/enemies/e21.webp",
  "./assets/enemies/e22.webp",
  "./assets/enemies/e23.webp",
  "./assets/enemies/e24.webp",
  "./assets/enemies/e25.webp",
  "./assets/enemies/e26.webp",
  "./assets/enemies/e27.webp",
  "./assets/enemies/e28.webp",
  "./assets/enemies/e29.webp",
  "./assets/enemies/e30.webp",
  "./assets/icons/favicon-32.png",
  "./assets/icons/icon-180.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./css/base.css",
  "./css/battle.css",
  "./css/bg.css",
  "./css/novel.css",
  "./css/screens.css",
  "./css/training.css",
  "./data/balance.json",
  "./data/characters.json",
  "./data/endings.json",
  "./data/enemies.json",
  "./data/partners.json",
  "./data/parts.json",
  "./data/questions/eng/hard.json",
  "./data/questions/eng/progressive.json",
  "./data/questions/eng/review.json",
  "./data/questions/eng/u0.json",
  "./data/questions/eng/u1.json",
  "./data/questions/eng/u10.json",
  "./data/questions/eng/u2.json",
  "./data/questions/eng/u3.json",
  "./data/questions/eng/u4.json",
  "./data/questions/eng/u5.json",
  "./data/questions/eng/u6_u7.json",
  "./data/questions/eng/u8.json",
  "./data/questions/eng/u9.json",
  "./data/questions/index.json",
  "./data/questions/jpn/bushu.json",
  "./data/questions/jpn/hard.json",
  "./data/questions/jpn/jukugo.json",
  "./data/questions/jpn/kanazukai.json",
  "./data/questions/jpn/part2.json",
  "./data/questions/jpn/part3.json",
  "./data/questions/jpn/part5.json",
  "./data/questions/jpn/reading.json",
  "./data/questions/jpn/review.json",
  "./data/questions/jpn/sentence_parts.json",
  "./data/questions/jpn/taketori.json",
  "./data/questions/math/construct.json",
  "./data/questions/math/eq.json",
  "./data/questions/math/expr.json",
  "./data/questions/math/hard.json",
  "./data/questions/math/inverse.json",
  "./data/questions/math/part3.json",
  "./data/questions/math/part5.json",
  "./data/questions/math/plane.json",
  "./data/questions/math/pm_add.json",
  "./data/questions/math/pm_div.json",
  "./data/questions/math/pm_mul.json",
  "./data/questions/math/pm_sign.json",
  "./data/questions/math/review.json",
  "./data/questions/math/solid.json",
  "./data/questions/sci/earth.json",
  "./data/questions/sci/force.json",
  "./data/questions/sci/gas_sol_state.json",
  "./data/questions/sci/hard.json",
  "./data/questions/sci/light.json",
  "./data/questions/sci/part3.json",
  "./data/questions/sci/report.json",
  "./data/questions/sci/review.json",
  "./data/questions/sci/sound.json",
  "./data/questions/sci/substance.json",
  "./data/questions/sci/tools.json",
  "./data/questions/soc/hard.json",
  "./data/questions/soc/japan_features.json",
  "./data/questions/soc/japan_pos.json",
  "./data/questions/soc/kyushu.json",
  "./data/questions/soc/part3.json",
  "./data/questions/soc/regions.json",
  "./data/questions/soc/review.json",
  "./data/questions/soc/world.json",
  "./data/questions/soc/world_regions.json",
  "./data/rescue.json",
  "./data/scenario/ch00.txt",
  "./data/scenario/ch01.txt",
  "./data/scenario/ch02.txt",
  "./data/scenario/ch03.txt",
  "./data/scenario/ch04.txt",
  "./data/scenario/ch05.txt",
  "./data/scenario/ch06.txt",
  "./data/scenario/ch07.txt",
  "./data/scenario/ch08.txt",
  "./data/scenario/ch09.txt",
  "./data/scenario/ch10.txt",
  "./data/scenario/fin.txt",
  "./data/scenario/index.json",
  "./data/taunts/chimeikui.json",
  "./data/taunts/chinmoku.json",
  "./data/taunts/fuukyou.json",
  "./data/taunts/haibara.json",
  "./data/taunts/hakushi.json",
  "./data/taunts/hanten.json",
  "./data/taunts/houraku.json",
  "./data/taunts/kachou.json",
  "./data/taunts/kaika.json",
  "./data/taunts/kanpa_oni.json",
  "./data/taunts/kanrou.json",
  "./data/taunts/kokuyou.json",
  "./data/taunts/lete.json",
  "./data/taunts/lete2.json",
  "./data/taunts/lete3.json",
  "./data/taunts/lete_priest.json",
  "./data/taunts/matsuri.json",
  "./data/taunts/mojikui.json",
  "./data/taunts/rival.json",
  "./data/taunts/rival_exam.json",
  "./data/taunts/seidou.json",
  "./data/taunts/shade.json",
  "./data/taunts/shimi.json",
  "./data/taunts/shuchaku.json",
  "./data/taunts/tenbin.json",
  "./data/taunts/toki_bannin.json",
  "./data/taunts/tomi.json",
  "./data/taunts/tsukuyomi.json",
  "./data/taunts/uro.json",
  "./data/taunts/utsushimi.json",
  "./data/taunts/uzu.json",
  "./data/titles.json",
  "./index.html",
  "./js/answer.js",
  "./js/atmosphere.js",
  "./js/battle-view.js",
  "./js/battle.js",
  "./js/daily.js",
  "./js/dead.js",
  "./js/effects.js",
  "./js/exam.js",
  "./js/growth.js",
  "./js/main.js",
  "./js/mastery.js",
  "./js/names.js",
  "./js/novel.js",
  "./js/portrait.js",
  "./js/profile.js",
  "./js/pwa.js",
  "./js/questions.js",
  "./js/quiz.js",
  "./js/save.js",
  "./js/scenario.js",
  "./js/settings.js",
  "./js/sound.js",
  "./js/state.js",
  "./js/storage.js",
  "./js/title.js",
  "./js/titles.js",
  "./js/training.js",
  "./js/ui.js",
  "./manifest.json"
];
// BUILD:END

const CACHE = 'kokuin-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  // 新しい版は、画面の「更新」ボタンが押されるまで待つ
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('kokuin-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // ページを開くときは、保存しておいた index.html を使う
    const hit = await cache.match(req, { ignoreSearch: true }) ||
      (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (err) {
      return new Response('オフラインのため読み込めません', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
