// あそびかたの画面。遊びの流れ、カプセルの一覧、保護者向けの説明
import { CONFIG } from '../../config.js';
import { ITEMS, LISTED_ITEMS } from '../../rules/items.js';
import { PEST_INFO, plusPercent } from '../texts.js';
import { handleClicks, showScreen, topBar } from './screen-base.js';

// 保護者向けの説明。大人が読む文なので、ふりがなを付けない
const ADULT =
  '目的地までの 道のり・まちの 位置・名物・お金の 大きな 数を、遊びの 中で くり返し 使います。クイズは 人ごとに むずかしさを 変えられ、まちがえた 問題は 間を あけて もう一度 出ます。目安は 1回 30分ほど。1年ごとの 決算が、休けいの 区切りです。お店の 値段や もうけは ゲーム用の 数字で、実際の 値段では ありません。名物の「日本一・世界一」は 年によって 変わります。';

const LESSONS = [
  [
    '🎲 1. さいころを ふる',
    '出た 数だけ {線路|せんろ}を {進|すす}む。行きたい マスを タップしよう。まちには <b>とちゅうでも おりられる</b>よ。',
  ],
  [
    '🚩 2. もくてきちを めざす',
    `一番のりで 大きな ごほうび。ぴったりの 目で {着|つ}くと ${plusPercent(CONFIG.goal.exact)}！`,
  ],
  ['🏪 3. お店を 買う', 'まちに 止まると お店を 買える。3月の {終|お}わりに、1年分の もうけが 入る。'],
  [
    '🌟 4. まちの スター',
    `1つの まちの お店を ぜんぶ 買うと、もうけが ${CONFIG.shop.fullTown}{倍|ばい}。同じ まちに また 来ると お店を {育|そだ}てられる。`,
  ],
  ['👑 5. 地方の リーダー', 'その 地方で いちばん お店が 多い 人に、けっさんで リーダー{賞|しょう}。'],
  ['🌾 6. しゅうかく', 'りんごは 秋、みかんは 冬。お店の {旬|しゅん}の 月に お金が 入る。'],
  [
    `👛 7. ${PEST_INFO.name}`,
    'もくてきちから 一番 遠い 人に くっつく おじゃまもの。クイズに せいかいすると ふせげる。すれちがうと うつせるよ！',
  ],
  [
    '💰 8. まき{散|ち}らし',
    `${PEST_INFO.name}が 食べた お金は おなかに たまる。だれかが {着|つ}くと 地図に とび{散|ち}って、ひろった 人の もの。`,
  ],
  [
    '💊 9. カプセル{屋|や}さん',
    '{線路|せんろ}が {集|あつ}まる まちに ある。すきな カプセルを えらんで 買える。いらない ものは 売れる。',
  ],
  [
    '🐾 10. なかまと ごとうち',
    'お店を ぜんぶ 買うと なかまが 来る まちが ある。その 土地だけの {出来事|できごと}にも 出会える。',
  ],
  ['📡 11. 天気よほう', '{台風|たいふう}や 大雪が 来るかも。「10回に 7回」を 見て、そなえるか きめよう。'],
  ['🗼 12. ゆめの タワー', '1つだけの 大きな タワー。お金を ためて たてると、みんなの 青の マスが ふえる。'],
  [
    '🤝 13. みんなで',
    'きょうそう しない {遊|あそ}びかた。みんなの お金を 足して、めあてを めざす。お金も わけ合える。',
  ],
  ['❓ 14. クイズ', '小さい 子も おとなも、自分に 合った むずかしさ。まちがえた {問題|もんだい}は また 出る。'],
  ['🏅 15. {勝|か}ち{負|ま}け', '<b>もっている お金 ＋ お店の ねだん</b>が いちばん 多い 人の {勝|か}ち！'],
];

const lessonCard = ([title, text]) => `<div><b>${title}</b>${text}</div>`;

const itemCard = ({ icon, name, text }) =>
  `<div class="item"><span class="ei">${icon}</span><div><b>${name}</b><span>${text}</span></div></div>`;

export function showHowToPlay(go) {
  const items = LISTED_ITEMS.map((id) => itemCard(ITEMS[id])).join('');
  const screen = showScreen(
    [
      topBar('📘 あそびかた'),
      `<div class="how">${LESSONS.map(lessonCard).join('')}</div>`,
      '<h2 style="margin:1em 0 .5em">🎒 カプセルの {中身|なかみ}</h2>',
      `<div class="items" style="width:100%;max-width:64em">${items}</div>`,
      `<div class="box adult" style="max-width:64em;width:100%;margin-top:1em"><h3>おうちの 方へ</h3><p class="grown">${ADULT}</p></div>`,
    ].join(''),
    'solid',
  );
  handleClicks(screen, { '[data-go]': () => go('title') });
}
