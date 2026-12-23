// ミラクル新聞の画面。試合のあとに新聞を作って保存し、結果の画面とずかんで見せる
// 紙面の描画と保存は js/newspaper.js
import { CONFIG } from '../config.js';
import { CHARACTERS } from '../characters.js';
import { initSound, sfx } from '../sound.js';
import { roboFace } from '../navi.js';
import { COURTS, WEATHERS } from '../stages.js';
import { icon } from '../icons.js';
import {
  createReporter,
  headline,
  saveNews,
  loadNews,
  nextIssue,
  drawNewspaper,
  paperBlob,
  savePaper,
  paperDate,
} from '../newspaper.js';
import { $ } from '../dom.js';
import { me, cpu } from '../game/actors.js';
import { portraits } from '../game/roster.js';
import { stage } from '../game/scene-setup.js';
import { G } from '../game/state.js';
import { navi, naviPraise } from './navigator.js';

// 自分が点を取った場面を撮り、試合ごとに一番よい写真を1枚残す
export const reporter = createReporter();
// 直前の試合の記事。新聞ができなかったときは null
export let newsNow = null;
// 大きな canvas に描いてある記事
export let newsDrawn = null;
// その記事の保存用の画像（JPEG）。用意ができるまで null
export let newsBlob = null;
// 結果の画面を離れるたびに増える番号。遅れて終わった描画が、次の画面に新聞を出すのを防ぐ
export let newsTok = 0;
// 紙面に入れる顔の絵。記者（robo）と、対戦した2人。記者がロボマルのときは、顔写真ではなく描いた顔を使う
const newsArt = (e) => ({
  robo:
    e.repKey && e.repKey !== CONFIG.navi.who && portraits[e.repKey]
      ? portraits[e.repKey].face
      : roboFace(e.mood || 'happy'),
  me: portraits[e.me]?.face,
  cpu: portraits[e.cpu]?.face,
});
export function hideNews() {
  newsTok++;
  $('newsBtn').classList.add('off');
  $('newsBtn').classList.remove('pop');
  $('news').classList.remove('show');
}

// 新聞を大きな canvas に描き、保存用の画像も先に作っておく
// iPad では、共有の画面をボタンを押した直後の処理からしか開けないため
async function paintNews(e) {
  if (newsDrawn === e) return $('newsCv');
  newsDrawn = null;
  newsBlob = null;
  $('newsSave').disabled = true;
  const cv = await drawNewspaper($('newsCv'), e, newsArt(e));
  newsDrawn = e;
  paperBlob(cv).then((b) => {
    if (newsDrawn === e) {
      newsBlob = b;
      $('newsSave').disabled = !b;
    }
  });
  return cv;
}

// 試合の結果の画面から呼ぶ。一番よい写真で新聞を作って保存し、カードの右上に小さく出す。練習では作らない
export function overNews(won) {
  hideNews();
  newsNow = null;
  const b = reporter.best;
  if (!b || G.practice) return;
  const st = stage.state;
  const W = WEATHERS[st.weather];
  const { text, mood } = naviPraise(won);
  const e = {
    no: nextIssue(),
    t: Date.now(),
    photo: b.photo,
    pw: b.pw,
    ph: b.ph,
    kind: b.kind,
    rally: b.rally,
    special: b.special,
    combo: b.combo,
    me: me.key,
    cpu: cpu.key,
    meName: me.name,
    cpuName: cpu.name,
    won,
    mood,
    repKey: navi.who,
    reporter: CHARACTERS[navi.who]?.name || 'ロボマル',
    sub: $('overScore').textContent.trim(),
    place: `${COURTS[st.court]?.name || ''}コート${W && !W.only ? `・${W.name}` : ''}`,
    praise: navi.fmt(text),
  };
  e.head = headline(e);
  saveNews(e);
  newsNow = e;
  const tok = newsTok;
  paintNews(e)
    .then((cv) => {
      if (tok !== newsTok || G.phase !== 'over') return;
      const th = $('newsThumb');
      th.getContext('2d').drawImage(cv, 0, 0, th.width, th.height);
      setTimeout(() => {
        if (tok !== newsTok || G.phase !== 'over') return;
        const btn = $('newsBtn');
        btn.classList.remove('off');
        void btn.offsetWidth;
        btn.classList.add('pop');
        sfx.swoosh();
      }, CONFIG.news.popDelay * 1000);
    })
    .catch((err) => console.warn('ミラクル新聞:', err));
}

// 新聞を大きく見せる。結果の画面と、ずかんの「きろく」から呼ぶ
export async function openNews(e) {
  if (!e) return;
  initSound();
  sfx.tap();
  await paintNews(e);
  $('news').classList.add('show');
  sfx.swoosh();
}

// ずかんの「きろく」に、保存してある新聞を新しい順に並べる
export function paintZukanNews() {
  const list = loadNews();
  $('zkNews').innerHTML = list.length
    ? `<div class="setH">${icon('news')} しんぶん</div><div class="nps">${list.map((e, i) => `<button class="np" data-n="${i}"><img src="${e.photo}" alt=""><b>${paperDate(e.t).replace(/^[0-9]+年/, '')}</b></button>`).join('')}</div>`
    : '';
}

export function initNewsView() {
  $('newsBtn').addEventListener('click', () => openNews(newsNow));
  $('newsClose').addEventListener('click', () => {
    sfx.tap();
    $('news').classList.remove('show');
  });
  $('newsSave').addEventListener('click', () => {
    const e = newsDrawn;
    if (!e || !newsBlob) return;
    const d = new Date(e.t);
    const z = (n) => String(n).padStart(2, '0');
    sfx.tap();
    savePaper(newsBlob, `rally-shinbun-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${e.no}.jpg`);
  });
}
