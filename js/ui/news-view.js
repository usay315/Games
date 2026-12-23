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
let drawnArticle = null;
// その記事の保存用の画像（JPEG）。用意ができるまで null
let drawnImage = null;
// 結果の画面を離れるたびに増える番号。遅れて終わった描画が、次の画面に新聞を出すのを防ぐ
let newsToken = 0;
// 紙面に入れる顔の絵。記者（robo）と、対戦した2人。記者がロボマルのときは、顔写真ではなく描いた顔を使う
const newsArt = (article) => ({
  robo:
    article.repKey && article.repKey !== CONFIG.navi.who && portraits[article.repKey]
      ? portraits[article.repKey].face
      : roboFace(article.mood || 'happy'),
  me: portraits[article.me]?.face,
  cpu: portraits[article.cpu]?.face,
});
export function hideNews() {
  newsToken++;
  $('newsBtn').classList.add('off');
  $('newsBtn').classList.remove('pop');
  $('news').classList.remove('show');
}

// 新聞を大きな canvas に描き、保存用の画像も先に作っておく
// iPad では、共有の画面をボタンを押した直後の処理からしか開けないため
async function paintNews(article) {
  if (drawnArticle === article) return $('newsCv');
  drawnArticle = null;
  drawnImage = null;
  $('newsSave').disabled = true;
  const cv = await drawNewspaper($('newsCv'), article, newsArt(article));
  drawnArticle = article;
  paperBlob(cv).then((image) => {
    if (drawnArticle !== article) return;
    drawnImage = image;
    $('newsSave').disabled = !image;
  });
  return cv;
}

// 試合の結果の画面から呼ぶ。一番よい写真で新聞を作って保存し、カードの右上に小さく出す。練習では作らない
export function overNews(won) {
  hideNews();
  newsNow = null;
  const best = reporter.best;
  if (!best || G.practice) return;
  const article = makeArticle(best, won);
  saveNews(article);
  newsNow = article;
  const token = newsToken;
  const stillOver = () => token === newsToken && G.phase === 'over';
  paintNews(article)
    .then((cv) => popThumbnail(cv, stillOver))
    .catch((err) => console.warn('ミラクル新聞:', err));
}

// 一番よい写真 best と、いまの試合の結果から記事を作る
function makeArticle(best, won) {
  const { court, weather } = stage.state;
  const W = WEATHERS[weather];
  const { text, mood } = naviPraise(won);
  const article = {
    no: nextIssue(),
    t: Date.now(),
    photo: best.photo,
    pw: best.pw,
    ph: best.ph,
    kind: best.kind,
    rally: best.rally,
    special: best.special,
    combo: best.combo,
    me: me.key,
    cpu: cpu.key,
    meName: me.name,
    cpuName: cpu.name,
    won,
    mood,
    repKey: navi.who,
    reporter: CHARACTERS[navi.who]?.name || 'ロボマル',
    sub: $('overScore').textContent.trim(),
    place: `${COURTS[court]?.name || ''}コート${W && !W.only ? `・${W.name}` : ''}`,
    praise: navi.fmt(text),
  };
  article.head = headline(article);
  return article;
}

// 描いた新聞を縮めて、結果のカードの右上に出す。stillOver が false なら、もう結果の画面にいないので出さない
function popThumbnail(cv, stillOver) {
  if (!stillOver()) return;
  const thumb = $('newsThumb');
  thumb.getContext('2d').drawImage(cv, 0, 0, thumb.width, thumb.height);
  setTimeout(() => {
    if (!stillOver()) return;
    const btn = $('newsBtn');
    btn.classList.remove('off');
    void btn.offsetWidth;
    btn.classList.add('pop');
    sfx.swoosh();
  }, CONFIG.news.popDelay * 1000);
}

// 新聞を大きく見せる。結果の画面と、ずかんの「きろく」から呼ぶ
export async function openNews(article) {
  if (!article) return;
  initSound();
  sfx.tap();
  await paintNews(article);
  $('news').classList.add('show');
  sfx.swoosh();
}

// ずかんの「きろく」に、保存してある新聞を新しい順に並べる
export function paintZukanNews() {
  const list = loadNews();
  const items = list.map(
    (article, i) =>
      `<button class="np" data-n="${i}"><img src="${article.photo}" alt=""><b>${paperDate(article.t).replace(/^[0-9]+年/, '')}</b></button>`,
  );
  $('zkNews').innerHTML = list.length
    ? `<div class="setH">${icon('news')} しんぶん</div><div class="nps">${items.join('')}</div>`
    : '';
}

export function initNewsView() {
  $('newsBtn').addEventListener('click', () => openNews(newsNow));
  $('newsClose').addEventListener('click', () => {
    sfx.tap();
    $('news').classList.remove('show');
  });
  $('newsSave').addEventListener('click', () => {
    if (!drawnArticle || !drawnImage) return;
    const d = new Date(drawnArticle.t);
    const pad2 = (n) => String(n).padStart(2, '0');
    sfx.tap();
    savePaper(
      drawnImage,
      `rally-shinbun-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${drawnArticle.no}.jpg`,
    );
  });
}
