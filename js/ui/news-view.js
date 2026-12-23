// ミラクル新聞の画面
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

export const reporter = createReporter(); // ミラクル新聞：自分が 取った すごい 点の 写真係（js/newspaper.js）
export let newsNow = null;
export let newsDrawn = null;
export let newsBlob = null;
export let newsTok = 0;
// 記者（その ときの ふきだしの 人）と 2人の 顔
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

// 新聞を 大きな canvas に 描いて、ほぞん用の 絵も 先に 作る（iPad は 押した すぐ あとで ないと 共有の 画面が 出ない）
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

// けっか：この しあいの いちばん すごい 写真から 新聞を 作って 保存し、カードの 右上に 小さく 出す（れんしゅうは なし）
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

// 大きく 見る（けっかの 画面・ずかんの「きろく」）
export async function openNews(e) {
  if (!e) return;
  initSound();
  sfx.tap();
  await paintNews(e);
  $('news').classList.add('show');
  sfx.swoosh();
}

// ずかんの「きろく」：新しい 新聞（CONFIG.news.keep まい）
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
