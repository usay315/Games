// 遊びの外の画面：タイトル・マップえらび・じゅんび・ずかん・クイズとっくん・遊びかた・けっか
import { CONFIG, CATEGORY_ICON } from '../config.js';
import { ITEMS, LISTED_ITEMS } from '../rules/items.js';
import { CHARACTERS, PLAYER_COLORS } from '../characters.js';
import { createGame } from '../rules/engine.js';
import { createQuiz, withKana } from '../rules/quiz.js';
import { $, $$, ruby, nameWithKana, faceImage, htmlToElement, money, sheet, chart } from './dom.js';
import { sfx as SE, playBgm } from '../sound/sound.js';
import {
  quizPanel,
  loadMapShape,
  segmentButtons,
  onSegment,
  volumeRows,
  changeVolume,
  rankRows,
  SPEED_OPTIONS,
  CPU_SPEED_RATE,
  paceRows,
  savePace,
  tuneRow,
  voiceRow,
  graphicsRow,
  teamBar,
  PEST_INFO,
} from './panels.js';
import { showZukan as zukanPage } from './zukan.js';
import { showMyTown as minePage } from './my-town.js';
import { kmText } from '../rules/trip.js';
import { openTripSheet } from './trip-sheet.js';
import {
  SPEED_PARTS,
  GRADE,
  gradeOf,
  graphicsText,
  speedText,
  lastSpeedResult as lastSpeed,
} from '../scene/speed-test.js';
import { playLogs, advise, minutes, playLogText } from '../play/play-log.js';
import {
  TICKET_GOODS,
  TICKET_KINDS,
  tickets,
  equippedGoods,
  addTickets,
  exchangeTicket,
  equip,
  earnedTickets,
} from '../save/tickets.js';
import { setHorn } from '../sound/sound.js';
import {
  store,
  zukan,
  savedGames,
  freeSlot,
  deleteSave,
  settings,
  setSetting,
  quizLog,
  weakQuestions,
  addQuiz,
  addPlay,
  addResult,
  addTrip,
  countUp,
  checkMedals,
  medals,
  unlockedSkins,
  SKINS,
  myTowns,
  knownFeatures,
} from '../save/profile.js';

const V = new URL(import.meta.url).search;
const data = {};
export const loadMapData = async (id) => (data[id] ||= (await import(`../../data/${id}.js${V}`)).default);
const root = () => $('#screen');
const show = (html, cls = '') => {
  root().innerHTML = '';
  const s = htmlToElement(`<section class="scr ${cls}">${html}</section>`);
  root().append(s);
  return s;
};
export const clearScreen = () => {
  root().innerHTML = '';
};
const top = (t) =>
  `<div class="topBar"><button class="btn" data-go="back" data-snd="back">◀ もどる</button><h1>${ruby(t)}</h1></div>`;

// ロゴ：線路の上を走る汽車と太い字（ぜんぶ SVG）
export const LOGO = `<svg class="logo" viewBox="0 0 760 300" role="img" aria-label="${CONFIG.title} ${CONFIG.sub}"><defs><linearGradient id="lg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff27a"/><stop offset=".55" stop-color="#ffc21f"/><stop offset="1" stop-color="#ff8a1f"/></linearGradient><path id="lgA" d="M30 236 Q380 190 730 236"/></defs>
<g stroke="#14213a" stroke-width="9" stroke-linecap="round"><path d="M20 262 Q380 210 740 262" fill="none" stroke-width="12"/><path d="M20 284 Q380 232 740 284" fill="none" stroke-width="12"/>${Array.from(
  { length: 17 },
  (_, i) => {
    const x = 40 + i * 42.5;
    const y = 256 - 26 * (1 - ((x - 380) / 360) ** 2);
    return `<path d="M${x} ${y - 5}v34" stroke="#a9794c"/>`;
  },
).join('')}</g>
<g font-family="'MT Display','MT Head',sans-serif" font-size="172" text-anchor="middle" paint-order="stroke" stroke-linejoin="round">${[
  ['ま', 100, 172, -7],
  ['ち', 246, 154, -3],
  ['ト', 386, 150, 2],
  ['レ', 520, 154, 5],
  ['！', 650, 172, 10],
]
  .map(
    ([c, x, y, r]) =>
      `<g transform="translate(${x} ${y}) rotate(${r})"><text stroke="#14213a" stroke-width="40" fill="#14213a" y="7">${c}</text><text stroke="#fff" stroke-width="20" fill="#fff">${c}</text><text fill="${c === 'ト' || c === 'レ' ? '#ff4d5a' : 'url(#lg1)'}">${c}</text></g>`,
  )
  .join('')}</g>
<g transform="translate(612 196)"><rect x="-6" y="-2" width="70" height="38" rx="9" fill="#2f8cff" stroke="#14213a" stroke-width="7"/><rect x="38" y="-30" width="34" height="66" rx="7" fill="#ff4d5a" stroke="#14213a" stroke-width="7"/><rect x="46" y="-20" width="18" height="17" rx="3" fill="#d5f3ff"/><path d="M8-2v-20h16v20" fill="#ffd23f" stroke="#14213a" stroke-width="7"/><circle cx="12" cy="40" r="12" fill="#fff" stroke="#14213a" stroke-width="7"/><circle cx="50" cy="40" r="12" fill="#fff" stroke="#14213a" stroke-width="7"/></g>
<text font-family="'MT Head',sans-serif" font-size="35" text-anchor="middle" x="330" y="246" fill="#fff" stroke="#14213a" stroke-width="13" paint-order="stroke" stroke-linejoin="round">${CONFIG.sub}</text></svg>`;

export function showTitle(go) {
  const sv = savedGames().filter(Boolean);
  const z = zukan();
  const n = Object.keys(z.towns).length;
  const md = Object.keys(medals()).length;
  const s = show(
    `<div style="height:.5em"></div><div class="mid">${LOGO}<div class="tRow"><button class="btn red big pulse" data-go="mode">🚂 あそぶ</button>${sv.length ? `<button class="btn sun big" data-go="resume">📖 つづきから</button>` : ''}</div>${sv.length ? `<p class="cap">つづき：${sv.map((x) => saveName(x.s)).join('　／　')}</p>` : ''}<div class="tRow"><button class="btn" data-go="zukan">📔 ずかん ${n ? `<small>${n}</small>` : ''}${md ? `<small class="md">🏅${md}</small>` : ''}</button><button class="btn" data-go="mine">🏠 じぶんの えき</button><button class="btn" data-go="tix">🎫 きっぷ ${tickets().n ? `<small>${tickets().n}</small>` : ''}</button><button class="btn" data-go="train">❓ クイズとっくん</button><button class="btn${zukan().plays || sv.length ? '' : ' sun'}" data-go="lesson">🔰 れんしゅう<small> 3分</small></button><button class="btn" data-go="how">📘 あそびかた</button><button class="btn" data-go="opt">⚙️ せってい</button></div></div><p class="cap">地図：Natural Earth　{国旗|こっき}：flag-icons　文字：Dela Gothic One・Mochiy Pop One・M PLUS Rounded 1c</p>`,
    'title',
  );
  s.onclick = (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    if (b.dataset.go === 'resume') {
      return sv.length === 1 ? go('resume', sv[0].slot) : slots('📖 どの つづき？', (x) => go('resume', x.slot));
    }
    go(b.dataset.go);
  };
  playBgm('menu');
}
const saveName = (s) =>
  `${s.map === 'world' ? '{世界|せかい}' : '日本'}${s.regions ? '（ちほう）' : ''}・${s.year}年目 ${s.month}月`;
// つづきの一覧（3つまで）。えらぶと f(つづき)
function slots(h, f, note = '') {
  const sh = sheet(
    $('#panel'),
    `<h2 class="ctr">${ruby(h)}</h2>${note}<div class="svL">${savedGames()
      .map((x) =>
        x
          ? `<button class="sv" data-s="${x.slot}"><b>${ruby(saveName(x.s))}</b><span>${x.s.players.map((p) => faceImage(p.char)).join('')}</span><small>${x.s.savedAt ? new Date(x.s.savedAt).toLocaleDateString('ja-JP') : ''}　${x.s.opts.years}年の たび</small></button>`
          : '',
      )
      .join('')}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
  );
  sh.veil.onclick = sh.close;
  sh.el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    sh.close();
    if (b.dataset.s) f(savedGames()[+b.dataset.s]);
  };
}

// ---------- マップ・長さ・人 ----------
const PRE = {
  japan: [
    ['hokkaido,tohoku,kanto,chubu', '{東日本|ひがしにほん}（{北海道|ほっかいどう}〜{中部|ちゅうぶ}）'],
    ['kinki,chugoku,shikoku,kyushu', '{西日本|にしにほん}（{近畿|きんき}〜{沖縄|おきなわ}）'],
    ['hokkaido,tohoku', '{北海道|ほっかいどう}・{東北|とうほく}'],
    ['kanto,chubu', '{関東|かんとう}・{中部|ちゅうぶ}'],
    ['kinki,chugoku,shikoku', '{近畿|きんき}・{中国|ちゅうごく}・{四国|しこく}'],
    ['kyushu', '{九州|きゅうしゅう}・{沖縄|おきなわ}'],
  ],
  world: [
    ['asia,oceania', 'アジア・オセアニア'],
    ['europe,africa', 'ヨーロッパ・アフリカ'],
    ['namerica,samerica', '南北アメリカ'],
  ],
};
export function showMapSelect(go) {
  const s = show(
    `${top('どこを たびする？')}<div class="cards"><button class="card" data-m="japan"><span class="bigE">🗾</span><h2>日本を めぐる</h2><p>47の {都道府県|とどうふけん}と 155の まち。{名物|めいぶつ}の お店を 買って、日本一の まちづくり。</p><span class="badge tagr">はじめて なら ここ</span></button><button class="card" data-m="world"><span class="bigE">🌍</span><h2>{世界|せかい}を めぐる</h2><p>{地球|ちきゅう}を くるくる 回して、68の 国と 126の まちへ。{国旗|こっき}や あいさつも 出てくる。</p></button><button class="card" data-m="part"><span class="bigE">🧩</span><h2>地方だけで {遊|あそ}ぶ</h2><p>せまい 地図だから、早く {着|つ}く。<b>みじかい 時間</b>で {遊|あそ}びたい ときに。</p></button></div>`.replace(
      /<p>[^]*?<\/p>/g,
      (x) => ruby(x),
    ),
    'solid mode',
  );
  s.onclick = (e) => {
    if (e.target.closest('[data-go]')) return go('title');
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m === 'part') part(go);
    else if (m) showSetup(go, { map: m });
  };
}
async function part(go) {
  const [J, W] = await Promise.all([loadMapData('japan'), loadMapData('world')]);
  const mapData = { japan: J, world: W };
  const cnt = (m, ids) =>
    mapData[m].towns.filter((t) =>
      ids.includes(mapData[m].regions.find((r) => r.id === mapData[m].areas.find((a) => a.id === t.area).region).id),
    ).length;
  const s = show(
    `${top('どの 地方で {遊|あそ}ぶ？')}${['japan', 'world']
      .map(
        (m) =>
          `<h2 style="margin:.4em 0">${m === 'japan' ? '🗾 日本' : '🌍 {世界|せかい}'}</h2><div class="regs" style="width:100%;max-width:64em">${PRE[
            m
          ]
            .map(([ids, n]) => {
              const l = ids.split(',');
              const c = mapData[m].regions.find((r) => l.includes(r.id))?.color || '#fff';
              return `<button data-m="${m}" data-r="${ids}" style="background:${c}">${ruby(n).replace(/・/g, '・<wbr>')}<small>まち ${cnt(m, l)}</small></button>`;
            })
            .join('')}</div>`,
      )
      .join('')}`,
    'solid',
  );
  s.onclick = (e) => {
    if (e.target.closest('[data-go]')) return go('mode');
    const b = e.target.closest('[data-r]');
    if (b) {
      showSetup(go, {
        map: b.dataset.m,
        regions: b.dataset.r.split(','),
        label: PRE[b.dataset.m].find((x) => x[0] === b.dataset.r)[1],
      });
    }
  };
}
const QLV = [
  [1, '1・2年'],
  [2, '3・4年'],
  [3, 'おとな'],
];
const CLV = [
  ['easy', 'よわい'],
  ['normal', 'ふつう'],
  ['hard', 'つよい'],
];
const PLV = [
  [0, 'なし'],
  [1, 'すこし'],
  [2, 'たくさん'],
];
const DEF = {
  far: 'normal',
  team: 0,
  feat: 'step',
  mine: 'on',
  slots: [
    { on: 'me', char: 'yu', q: 1, c: 'normal' },
    { on: 'cpu', char: 'gaku', q: 2, c: 'easy' },
    { on: 'cpu', char: 'rin', q: 2, c: 'normal' },
    { on: 'no', char: 'rex', q: 2, c: 'normal' },
  ],
  years: 3,
  pest: 'on',
  tricks: 'on',
  riddle: 'off',
  cheer: 'on',
};
export function showSetup(go, M) {
  const st = { ...structuredClone(DEF), ...store.get('setup', {}) };
  if (M.regions && !store.get('setup', null)) st.years = 1;
  const skins = unlockedSkins();
  const skinOf = (p) => {
    const k = skins.find((x) => x.id === p.skin);
    return k?.body ? `linear-gradient(135deg, ${k.body} 55%, ${k.dark} 55%)` : 'var(--c)';
  };
  const mineN = myTowns().filter((t) => t.map === M.map).length;
  const kn = knownFeatures();
  const slotH = (p, i) =>
    `<div class="slot" style="--c:${PLAYER_COLORS[i]}${p.on === 'no' ? ';opacity:.55' : ''}"><button class="fbtn" data-face="${i}" aria-label="キャラを かえる">${faceImage(p.char)}</button><div><div class="nm">${CHARACTERS[p.char].name}<small>${CHARACTERS[p.char].tag}</small></div>${p.on === 'me' ? `<small>クイズ</small> ${segmentButtons(`q${i}`, QLV, p.q)}` : p.on === 'cpu' ? `<small>強さ</small> ${segmentButtons(`c${i}`, CLV, p.c)}<small class="lk">すき ${CATEGORY_ICON[CHARACTERS[p.char].like]}</small>` : ''}${p.on !== 'no' && st.hand ? `<div><small>おたすけ</small> ${segmentButtons(`h${i}`, PLV, p.h || 0)}</div>` : ''}${p.on !== 'no' && skins.length > 1 ? `<button class="btn skB" data-skin="${i}" aria-label="{汽車|きしゃ}の 色"><i style="background:${skinOf(p)}"></i>{汽車|きしゃ}</button>` : ''}</div>${segmentButtons(
      `on${i}`,
      i
        ? [
            ['me', '人'],
            ['cpu', 'CPU'],
            ['no', 'なし'],
          ]
        : [
            ['me', '人'],
            ['cpu', 'CPU'],
          ],
      p.on,
    )}</div>`;
  // 1手ばんの秒：人＝考える 15 ＋動き 6、CPU＝動き 8.7（どちらも「ふつう」のとき。動きは実測。tools/machitore/README.md）
  const mins = () => {
    const c = (k) => st.slots.filter((p) => p.on === k).length;
    const g = settings();
    const sh = g.scene === 'short' ? 0.75 : 1;
    const cpu = g.cpu === 'skip' ? 1 : (8.7 * sh) / g.pace / (CPU_SPEED_RATE[g.cpu] || 1);
    return Math.max(
      5,
      Math.round((st.years * 12 * (c('me') * (15 + (6 * sh) / g.pace) + c('cpu') * cpu)) / 60 / 5) * 5,
    );
  };
  const s = show('', 'solid');
  const draw = () => {
    s.innerHTML =
      ruby(`${top(`${M.map === 'world' ? '🌍 {世界|せかい}' : '🗾 日本'}${M.label ? `：${M.label}` : ''}`)}<div class="setup"><div class="box"><h3>だれが {遊|あそ}ぶ？（顔を タップで かえる）</h3>${st.slots.map(slotH).join('')}</div><div class="box"><h3>ルール</h3>
      <div class="opt"><span>あそびかた<small>${st.team ? 'みんなの そうしさんを 足して、めあてを めざす' : 'そうしさんが いちばん 多い 人の {勝|か}ち'}</small></span>${segmentButtons(
        'team',
        [
          [0, 'きそう'],
          [1, 'みんなで（やさしい）'],
          [2, 'みんなで'],
          [3, 'みんなで（むずかしい）'],
        ],
        st.team,
      )}</div>
      <div class="opt"><span>長さ<small>${st.duel ? 'お店を 5つずつ もって はじまる、1年だけの しょうぶ。' : ''}だいたい ${mins()}分（とちゅうで やめても ほぞん される）</small></span>${segmentButtons('years', [...CONFIG.years.map((y) => [y, `${y}年`]), ['duel', 'けっせん']], st.duel ? 'duel' : st.years)}</div>
      <div class="opt"><span>もくてきちまでの 道<small>「とおい」は 1回の {旅|たび}が 長く、ごほうびも 大きい</small></span>${segmentButtons(
        'far',
        [
          ['near', 'ちかい'],
          ['normal', 'ふつう'],
          ['far', 'とおい'],
        ],
        st.far,
      )}</div>
      <div class="opt"><span>すすむ はやさ<small>{遊|あそ}んで いる とちゅうでも ⏩で かえられる</small></span>${segmentButtons('pace', SPEED_OPTIONS, settings().pace)}</div>
      <button class="btn moreB" data-more>${st.more ? '▲ とじる' : '▼ くわしい ルール'}</button>${
        st.more
          ? `<div class="opt"><span>おたすけ（ハンデ）<small>えらんだ 人は、はじめの お金と カプセルが {多|おお}い</small></span>${segmentButtons(
              'hand',
              [
                [0, 'なし'],
                [1, 'つける'],
              ],
              st.hand || 0,
            )}</div>
      <div class="opt"><span>おじゃま ${PEST_INFO.name}<small>もくてきちから 遠い 人に くっつく</small></span>${segmentButtons(
        'pest',
        [
          ['on', 'あり'],
          ['mild', 'やさしい'],
          ['off', 'なし'],
        ],
        st.pest,
      )}</div>
      ${
        st.team
          ? ''
          : `<div class="opt"><span>いたずら カプセル<small>あい手を じゃまする カプセル</small></span>${segmentButtons(
              'tricks',
              [
                ['on', 'あり'],
                ['off', 'なし'],
              ],
              st.tricks,
            )}</div>`
      }
      <div class="opt"><span>じゃんけん・クイズ大会<small>同じ マスで 会ったら じゃんけん。12月は みんなで クイズ</small></span>${segmentButtons(
        'party',
        [
          ['on', 'あり'],
          ['off', 'なし'],
        ],
        st.party || 'on',
      )}</div>
      <div class="opt"><span>なぞなぞ もくてきち<small>行き先を ヒントで すいり する</small></span>${segmentButtons(
        'riddle',
        [
          ['off', 'なし'],
          ['on', 'あり'],
        ],
        st.riddle,
      )}</div>
      <div class="opt"><span>おうえん<small>まけて いる 人を 少し {助|たす}ける</small></span>${segmentButtons(
        'cheer',
        [
          ['on', 'あり'],
          ['off', 'なし'],
        ],
        st.cheer,
      )}</div>
      ${
        kn < CONFIG.features.length
          ? `<div class="opt"><span>あたらしい {遊|あそ}び<small>カプセル{屋|や}・天気・ニュースなど。はじめの 年は 2つだけ。年ごとに ふえる</small></span>${segmentButtons(
              'feat',
              [
                ['step', 'すこしずつ'],
                ['all', 'ぜんぶ'],
              ],
              st.feat,
            )}</div>`
          : ''
      }${
        mineN
          ? `<div class="opt"><span>🏠 じぶんの えき<small>${mineN}つ 作って ある</small></span>${segmentButtons(
              'mine',
              [
                ['on', '入れる'],
                ['off', '入れない'],
              ],
              st.mine,
            )}</div>`
          : ''
      }`
          : ''
      }
      <div class="row"><button class="btn red big pulse" data-start>しゅっぱつ！ 🚂</button></div></div></div>`);
  };
  draw();
  onSegment(s, (k, v) => {
    const m = k.match(/^(on|q|c|h)(\d)$/);
    if (m) {
      const p = st.slots[+m[2]];
      if (m[1] === 'on') p.on = v;
      else p[m[1]] = 'qh'.includes(m[1]) ? +v : v;
    } else if (k === 'years') {
      st.duel = v === 'duel' ? 1 : 0;
      st.years = st.duel ? 1 : +v;
    } else if (k === 'pace') savePace(k, v);
    else st[k] = ['team', 'hand'].includes(k) ? +v : v;
    if (st.slots.filter((p) => p.on !== 'no').length < 1) st.slots[0].on = 'me';
    const y = s.scrollTop;
    store.set('setup', st);
    draw();
    s.scrollTop = y;
  });
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-go]')) return go('mode');
    if (e.target.closest('[data-more]')) {
      st.more = !st.more;
      const y = s.scrollTop;
      store.set('setup', st);
      draw();
      s.scrollTop = y;
      return;
    }
    const f = e.target.closest('[data-face]');
    if (f) {
      const i = +f.dataset.face;
      const sh = sheet(
        $('#panel'),
        `<h2 class="ctr">だれに する？</h2><div class="faces">${Object.entries(CHARACTERS)
          .map(([id, c]) => {
            const u = st.slots.findIndex((p) => p.char === id);
            return `<button data-c="${id}" class="${u >= 0 && u !== i && st.slots[u].on !== 'no' ? 'used' : ''}">${faceImage(id)}${c.name}<small>${c.tag}</small></button>`;
          })
          .join('')}</div>`,
      );
      sh.veil.onclick = sh.close;
      sh.el.onclick = (q) => {
        const c = q.target.closest('[data-c]')?.dataset.c;
        if (!c) return;
        const u = st.slots.findIndex((p) => p.char === c);
        if (u >= 0 && u !== i) st.slots[u].char = st.slots[i].char;
        st.slots[i].char = c;
        store.set('setup', st);
        sh.close();
        draw();
      };
    }
    const sk = e.target.closest('[data-skin]');
    if (sk) {
      const p = st.slots[+sk.dataset.skin];
      const sh = sheet(
        $('#panel'),
        `<h2 class="ctr">${ruby('{汽車|きしゃ}の 色を えらぼう')}</h2><p class="ctr sub">🏅 メダルが ふえると、色が ふえるよ</p><div class="skL">${SKINS.map(
          (k) => {
            const ok = skins.includes(k);
            return `<button data-k="${k.id}" ${ok ? '' : 'disabled'} class="${(p.skin || '') === k.id ? 'on' : ''}"><i style="background:${k.body ? `linear-gradient(135deg, ${k.body} 55%, ${k.dark} 55%)` : PLAYER_COLORS[+sk.dataset.skin]}"></i>${ok ? k.name : `🏅${k.need}`}</button>`;
          },
        ).join('')}</div><div class="row"><button class="btn" data-x data-snd="back">もどる</button></div>`,
      );
      sh.veil.onclick = sh.close;
      sh.el.onclick = (q) => {
        const b = q.target.closest('button');
        if (!b) return;
        if ('k' in b.dataset) p.skin = b.dataset.k;
        store.set('setup', st);
        sh.close();
        draw();
      };
      return;
    }
    if (e.target.closest('[data-start]')) {
      const on = st.slots.filter((p) => p.on !== 'no');
      const run = (slot) =>
        go('start', {
          map: M.map,
          slot,
          opts: {
            far: st.far,
            duel: !!st.duel,
            party: st.party !== 'off',
            coop: on.length ? st.team : 0,
            feat: st.feat === 'all' ? 'all' : kn,
            custom: st.mine === 'on' ? myTowns().filter((t) => t.map === M.map) : [],
            years: st.years,
            regions: M.regions || null,
            pest: on.length > 1 ? st.pest : 'off',
            tricks: st.tricks === 'on',
            riddle: st.riddle === 'on',
            cheer: st.cheer === 'on',
            players: on.map((p) => ({
              char: p.char,
              name: CHARACTERS[p.char].name,
              human: p.on === 'me',
              level: p.c,
              plus: st.hand ? p.h || 0 : 0,
              skin: skins.some((k) => k.id === p.skin) ? p.skin : '',
              quizLv: p.on === 'me' ? p.q : 2,
              weak: p.on === 'me' ? weakQuestions(M.map, p.q) : [],
            })),
          },
        });
      const f = freeSlot();
      if (f >= 0) run(f);
      else {
        slots(
          'どれを {消|け}して はじめる？',
          (x) => {
            deleteSave(x.slot);
            run(x.slot);
          },
          `<p class="ctr sub">${ruby('つづきは 3つまで ほぞん できるよ')}</p>`,
        );
      }
    }
  });
}

// ---------- ずかん・じぶんのえき（zukan.js・mine.js） ----------
const U = { load: (id) => loadMapData(id), show: (...x) => show(...x), top: (t) => top(t) };
export const showZukanScreen = (go) => zukanPage(go, U);
export const showMyTownScreen = (go) => minePage(go, U);

// ---------- クイズとっくん（10問。まちがえた問題から出る） ----------
export function showQuizTraining(go) {
  const z = quizLog();
  const st = store.get('train', { map: 'japan', lv: 1 });
  const tot = z.ok + z.ng;
  const s = show(
    `${top('❓ クイズとっくん')}<div class="box" style="max-width:36em;width:100%"><p class="ctr" style="margin:.2em">10{問|もん} つづけて チャレンジ。まえに まちがえた {問題|もんだい}が また 出るよ。</p><div class="opt"><span>マップ</span>${segmentButtons(
      'map',
      [
        ['japan', '🗾 日本'],
        ['world', '🌍 {世界|せかい}'],
      ],
      st.map,
    )}</div><div class="opt"><span>むずかしさ</span>${segmentButtons('lv', QLV, st.lv)}</div>${tot ? `<div class="opt"><span>いままでの せいせき</span><b class="okT">${z.ok}／${tot} {問|もん} せいかい</b></div>` : ''}<div class="opt"><span>もう{一度|いちど} 出る {問題|もんだい}</span><b id="weakN"></b></div><div class="row"><button class="btn red big" data-start>はじめる</button></div></div>`,
    'solid',
  );
  const w = () => {
    $('#weakN').textContent = `${weakQuestions(st.map, st.lv).length}こ`;
  };
  w();
  onSegment(s, (k, v) => {
    st[k] = k === 'lv' ? +v : v;
    store.set('train', st);
    w();
  });
  s.addEventListener('click', async (e) => {
    if (e.target.closest('[data-go]')) return go('title');
    if (!e.target.closest('[data-start]')) return;
    const mapData = await loadMapData(st.map);
    const geo = await loadMapShape(st.map);
    const g = createGame(mapData, {
      players: [{ char: 'yu', name: '', human: true, quizLv: st.lv, weak: weakQuestions(st.map, st.lv) }],
    });
    const pl = g.state.players[0];
    let ok = 0;
    const ng = [];
    for (let i = 0; i < 10; i++) {
      const q = createQuiz(g.board, g.state, pl);
      g.state.asked.push(q.key);
      const p = quizPanel($('#panel'), g, mapData, q, { geo, count: `${i + 1}／10　◎${ok}` });
      const c = await p.ask();
      const r = c === q.answer;
      if (r) ok++;
      else ng.push(q);
      addQuiz(st.map, st.lv, q, r);
      await p.reveal(c, r);
      p.close();
    }
    SE.star();
    const sh = sheet(
      $('#panel'),
      `<h2 class="ctr">${ok >= 9 ? '🏆 すごい！' : ok >= 6 ? '🎉 いいね！' : '💪 また やろう！'} 10{問|もん}中 ${ok}{問|もん} せいかい</h2>${ng.length ? `<p class="ctr sub">まちがえた {問題|もんだい}は、また あとで 出るよ。もう{一度|いちど} 見て おこう</p>${ng.map((q) => `<div class="fact"><span>${ruby(q.why)}</span></div>`).join('')}` : ''}<div class="row"><button class="btn" data-snd="back">おわる</button><button class="btn red">もう 10{問|もん}</button></div>`,
    );
    const [a, b] = $$('button', sh.el);
    a.onclick = () => {
      sh.close();
      showQuizTraining(go);
    };
    b.onclick = () => {
      sh.close();
      showQuizTraining(go);
      $('[data-start]', root()).click();
    };
  });
}

// ---------- 旅のきっぷ：とりかえる・つける ----------
export function showTickets(go) {
  const draw = () => {
    const t = tickets();
    s.innerHTML = ruby(
      `${top('🎫 {旅|たび}の きっぷ')}<div class="tixN"><b>${t.n}</b>まい もって いる<small>さいごまで {遊|あそ}ぶと もらえる。お金では 買えないよ</small></div>${Object.entries(
        TICKET_KINDS,
      )
        .map(
          ([k, [i, n]]) =>
            `<h2 class="hd">${i} ${n}</h2><div class="tixL">${TICKET_GOODS.filter((g) => g.k === k)
              .map((g) => {
                const have = t.have[g.id];
                const on = t.on[k] === g.id;
                return `<button data-g="${g.id}" class="${have ? 'have' : ''} ${on ? 'on' : ''}" ${have || t.n >= g.cost ? '' : 'disabled'}><i style="${g.bg ? `background:${g.bg};color:${g.dot}` : g.colors ? `background:linear-gradient(135deg, ${g.colors.join(', ')})` : ''}">${g.icon}</i><b>${g.name}</b><small>${on ? '✓ つけて いる' : have ? 'つける' : `🎫 ${g.cost}まい`}</small></button>`;
              })
              .join('')}</div>`,
        )
        .join('')}`,
    );
  };
  const s = show('', 'solid');
  draw();
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-go]')) return go('title');
    const b = e.target.closest('[data-g]');
    if (!b) return;
    const g = TICKET_GOODS.find((x) => x.id === b.dataset.g);
    if (tickets().have[g.id]) equip(g.k, g.id);
    else if (b.dataset.sure) {
      exchangeTicket(g.id);
      SE.star();
    } else {
      $$('[data-sure]', s).forEach((x) => {
        delete x.dataset.sure;
      });
      b.dataset.sure = 1;
      $('small', b).textContent = 'とりかえる？';
      b.classList.add('sure');
      return;
    }
    setHorn(equippedGoods('horn')?.id);
    if (g.k === 'horn' && equippedGoods('horn')) SE.whistle();
    const y = s.scrollTop;
    draw();
    s.scrollTop = y;
  });
}

// ---------- 遊びかた・せってい ----------
export function showHowToPlay(go) {
  const L = [
    [
      '🎲 1. さいころを ふる',
      '出た 数だけ {線路|せんろ}を {進|すす}む。行きたい マスを タップしよう。まちには <b>とちゅうでも おりられる</b>よ。',
    ],
    ['🚩 2. もくてきちを めざす', '一番のりで 大きな ごほうび。ぴったりの 目で {着|つ}くと ＋30％！'],
    ['🏪 3. お店を 買う', 'まちに 止まると お店を 買える。3月の {終|お}わりに、1年分の もうけが 入る。'],
    [
      '🌟 4. まちの スター',
      '1つの まちの お店を ぜんぶ 買うと、もうけが 2{倍|ばい}。同じ まちに また 来ると お店を {育|そだ}てられる。',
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
  const s = show(
    `${top('📘 あそびかた')}<div class="how">${L.map(([b, t]) => `<div><b>${b}</b>${ruby(t)}</div>`).join('')}</div><h2 style="margin:1em 0 .5em">🎒 カプセルの {中身|なかみ}</h2><div class="items" style="width:100%;max-width:64em">${LISTED_ITEMS.map(
      (k) => ITEMS[k],
    )
      .map(
        (I) =>
          `<div class="item"><span class="ei">${I.icon}</span><div><b>${ruby(I.name)}</b><span>${ruby(I.text)}</span></div></div>`,
      )
      .join(
        '',
      )}</div><div class="box adult" style="max-width:64em;width:100%;margin-top:1em"><h3>おうちの 方へ</h3><p class="grown">${ruby(ADULT)}</p></div>`,
    'solid',
  );
  s.onclick = (e) => {
    if (e.target.closest('[data-go]')) go('title');
  };
}
const ADULT =
  '目的地までの 道のり・まちの 位置・名物・お金の 大きな 数を、遊びの 中で くり返し 使います。クイズは 人ごとに むずかしさを 変えられ、まちがえた 問題は 間を あけて もう一度 出ます。目安は 1回 30分ほど。1年ごとの 決算が、休けいの 区切りです。お店の 値段や もうけは ゲーム用の 数字で、実際の 値段では ありません。名物の「日本一・世界一」は 年によって 変わります。';
export function showOptions(go) {
  const st = settings();
  const s = show(
    `${top('⚙️ せってい')}<div class="box" style="max-width:36em;width:100%">${volumeRows()}${ruby(paceRows(st))}<div class="opt"><span>道あんない<small>もくてきちに 近づく 道に ⭐を 出す（おまかせ：1・2年だけ）</small></span>${segmentButtons(
      'guide',
      [
        ['auto', 'おまかせ'],
        ['on', '出す'],
        ['off', '出さない'],
      ],
      st.guide === false ? 'auto' : st.guide,
    )}</div>${ruby(voiceRow(st))}${ruby(tuneRow(st))}${ruby(graphicsRow(st))}<div class="opt"><span>はやさ しらべ<small>この きかいで 絵が なめらかに うごくか、10びょうで はかる</small></span><button class="btn" data-spd>しらべる</button></div><div class="opt"><span>{遊|あそ}びの ようす<small>おうちの 人へ：どこで まよったか、何を 読んだか</small></span><button class="btn" data-wat>見る</button></div><div class="opt"><span>きろく<small>ずかん・メダル・せいせき・つづき・しおり・「本当に 行った！」・じぶんの えきを {消|け}す</small></span><button class="btn" data-del>{消|け}す</button></div></div>`,
    'solid',
  );
  onSegment(s, (k, v) => {
    if (!changeVolume(k, v)) savePace(k, v);
  });
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-go]')) go('title');
    if (e.target.closest('[data-spd]')) speedPick(go);
    if (e.target.closest('[data-wat]')) showPlayLog();
    const d = e.target.closest('[data-del]');
    if (d) {
      if (d.dataset.sure) {
        [
          'zukan',
          'quiz',
          'save',
          'save2',
          'save3',
          'setup',
          'seen',
          'train',
          'zmap',
          'ztab',
          'rec',
          'medals',
          'mine',
          'feat',
          'tix',
          'trips',
          'real',
          'watch',
          'speed',
        ].forEach(store.del);
        d.textContent = 'けしました';
        d.disabled = true;
      } else {
        d.dataset.sure = 1;
        d.textContent = '本当に けす？';
        d.classList.add('red');
      }
    }
  });
}
// 文をうつす（コピー）：できないきかいでは、えらんだ形で見せる
async function copy(b, text) {
  try {
    await navigator.clipboard.writeText(text);
    b.textContent = 'うつしました ✓';
  } catch {
    const t = htmlToElement(`<textarea class="cpT" readonly rows="8"></textarea>`);
    t.value = text;
    b.closest('.sheet').append(t);
    t.focus();
    t.select();
    b.textContent = '下の 文を えらんで コピー';
  }
}
const popB = (html, cls = '') => {
  const w = sheet($('#panel'), html, { cls });
  w.veil.onclick = w.close;
  w.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) w.close();
  });
  return w;
};

// ---------- はやさしらべ（はかるのは speed.js・画面の入れかえは main.js） ----------
function speedPick(go) {
  const o = lastSpeed();
  const w = popB(
    ruby(
      `<h2 class="ctr">📏 はやさ しらべ</h2><p class="ctr">10びょう くらい、じどうで ゲームが うごくよ。おわるまで さわらないで {待|ま}ってね。</p><div class="row"><button class="btn red" data-m="japan">🗾 日本で しらべる</button><button class="btn red" data-m="world">🌍 {世界|せかい}で しらべる</button></div>${o ? '<div class="row"><button class="btn" data-old>まえの けっか</button></div>' : ''}<div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>`,
    ),
  );
  w.el.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]');
    if (m) {
      w.close();
      go('speed', m.dataset.m);
    } else if (e.target.closest('[data-old]')) {
      w.close();
      showSpeedResult(go, o);
    }
  });
}
export const showSpeedProgress = () => {
  clearScreen();
  const e = htmlToElement(
    '<div class="scr spdS"><div class="spdN"><b>📏 しらべて いるよ</b><span></span><i><s></s></i></div></div>',
  );
  root().append(e);
  const t0 = performance.now();
  const all = SPEED_PARTS.reduce((n, p) => n + p[3], 900);
  const f = () => {
    if (!e.isConnected) return;
    $('s', e).style.width = `${Math.min(100, ((performance.now() - t0) / all) * 100)}%`;
    setTimeout(f, 200);
  };
  f();
  return (k) => {
    const p = SPEED_PARTS.find((x) => x[0] === k);
    $('span', e).innerHTML = ruby(`${p[1]} ${p[2]}`);
  };
};
export function showSpeedResult(go, r) {
  const bad = SPEED_PARTS.some(([k]) => gradeOf(r.res[k]) === 'slow');
  const cap = SPEED_PARTS.every(([k]) => Math.abs(r.res[k].fps - 30) <= 1 && r.res[k].low >= 27);
  const light = settings().gfx === 'light';
  const w = popB(
    ruby(
      `<h2 class="ctr">📏 はやさ しらべ：${r.map === 'world' ? '{世界|せかい}' : '日本'}</h2><div class="spdL">${SPEED_PARTS.map(
        ([k, i, n]) => {
          const x = r.res[k];
          const g = gradeOf(x);
          return `<div class="${g}"><i>${i}</i><span>${n}</span><b>${x.fps}<small>回／1びょう</small></b><u><s style="width:${Math.min(100, (x.fps / 60) * 100)}%"></s></u><em>${GRADE[g].join(' ')}</em><small>おそい とき ${x.low}回</small></div>`;
        },
      ).join(
        '',
      )}</div><p class="sub">{画質|がしつ}：${graphicsText(r.gfx)}　絵の {量|りょう}：${r.draw[0]}回・${Math.round(r.draw[1] / 10000)}万三角形　{画面|がめん}：${r.size.join('×')}（×${r.dpr}）</p><p class="tip">${cap ? 'ちょうど 30回で そろって いる ときは、きかいの「{低電力|ていでんりょく}モード」が 入って いるかも。' : bad ? `△が あるよ。${light ? 'ほかの アプリを とじて、もう一回 しらべて みよう。' : '{画質|がしつ}を「かるい」に すると、なめらかに なるかも。'}` : 'この きかいなら、このままで だいじょうぶ。'}</p><div class="row">${bad && !light ? '<button class="btn sun" data-li>かるい に する</button>' : ''}<button class="btn" data-cp>{数字|すうじ}を コピー</button><button class="btn" data-ag>もう一回</button><button class="btn" data-x data-snd="back">とじる</button></div>`,
    ),
    'spdP',
  );
  w.el.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cp]');
    if (c) copy(c, speedText(r));
    if (e.target.closest('[data-ag]')) {
      w.close();
      go('speed', r.map);
    }
    const l = e.target.closest('[data-li]');
    if (l) {
      setSetting('gfx', 'light');
      l.textContent = 'かるく しました ✓';
      l.disabled = true;
      $$('[data-seg="gfx"] button').forEach((b) => b.classList.toggle('on', b.dataset.v === 'light'));
    }
  });
}

// ---------- 遊びのようす（おうちの人へ） ----------
export function showPlayLog(i = 0) {
  const L = playLogs();
  const w = L[i];
  if (!w) {
    return popB(
      '<h2 class="ctr">👀 {遊|あそ}びの ようす</h2><p class="ctr">まだ ないよ。いちど {遊|あそ}ぶと、ここに 出るよ。</p><div class="row"><button class="btn" data-x data-snd="back">とじる</button></div>',
    );
  }
  const A = advise(w);
  const n = A.filter((x) => !x.ok).length;
  const s = popB(
    `<h2 class="ctr">👀 {遊|あそ}びの ようす</h2>${L.length > 1 ? `<div class="wtC">${L.map((x, k) => `<button data-i="${k}" class="${k === i ? 'on' : ''}">${x.map === 'world' ? '🌍' : '🗾'} ${x.d.replace(/^\d+\//, '')}</button>`).join('')}</div>` : ''}<p class="ctr sub">${w.map === 'world' ? '{世界|せかい}' : '日本'}・${w.years}年・${minutes(w)}分${w.over ? '' : '（とちゅう）'}。この きかいの 中だけの きろくです</p><div class="wtL">${A.map((x) => `<div class="${x.ok ? 'ok' : 'do'}"><i>${x.icon}</i><b>${x.name}</b><span>${x.val}</span>${x.ok ? '<em>✓</em>' : `<small>👉 ${x.todo}</small>`}</div>`).join('') || '<p class="ctr">人が {遊|あそ}んで いない 回だよ。</p>'}</div>${A.length ? `<p class="tip">${n ? '👉は、こう すると よく なるかも、という {目安|めやす}です。' : 'この まま つづけて だいじょうぶ そうです。'}数より、お子さんの ようすを 大切に して ください。</p>` : ''}<div class="row"><button class="btn sun" data-cp>この {数字|すうじ}を コピー</button><button class="btn" data-x data-snd="back">とじる</button></div>`,
    'wtP',
  );
  s.el.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cp]');
    const k = e.target.closest('[data-i]');
    if (c) copy(c, playLogText(w));
    if (k) {
      s.close();
      showPlayLog(+k.dataset.i);
    }
  });
  return s;
}

// ---------- けっか ----------
export function showResult(go, game, again, abroad) {
  const { state, board } = game;
  const r = state.over.ranking;
  const w = state.players[r[0].p];
  const tm = state.over.team;
  addPlay(tm ? tm.ok : w.human);
  const news = addResult(game);
  const trip = addTrip(game);
  const md = checkMedals();
  const leg = state.leg;
  const tk = earnedTickets(game, md.length);
  const tn = tk.reduce((n, x) => n + x[1], 0);
  const th = tn ? addTickets(tn) : 0;
  const NW = {
    best: 'さいこうの そうしさん',
    arrived: 'もくてきち',
    shops: 'お店の 数',
    towns: '行った まち',
    quiz: 'クイズ',
    friends: 'なかま',
    km: 'きょり',
    areas: '{県|けん}・国',
    ms: 'ミッション',
  };
  const top1 = (f, t, u) => {
    const l = state.players.map((p) => [p, f(p)]).sort((a, b) => b[1] - a[1])[0];
    return l[1] > 0
      ? `<div class="fact pz" data-e="${t[0]}"><span><b>${t[1]}</b><br>${l[0].name}（${u(l[1])}）</span></div>`
      : '';
  };
  const best = board.shops
    .map((_, i) => i)
    .filter((i) => state.shops[i].o >= 0 && i !== board.dream)
    .sort((a, b) => game.income(b) - game.income(a))[0];
  playBgm('win');
  SE.arrive();
  const s = show(
    `<h1 class="hd ctr" style="font-size:2em">🎊 けっか はっぴょう 🎊</h1>${tm ? `<div class="winner"><div class="team4">${state.players.map((p) => faceImage(p.char)).join('')}</div><h2 style="font-size:1.6em">${tm.ok ? 'めあて たっせい！ みんなの {勝|か}ち！' : 'あと 少し！ また {挑戦|ちょうせん}しよう'}</h2></div>${teamBar(tm)}` : `<div class="winner">${faceImage(w.char)}<h2 style="font-size:1.6em">${w.name}の {勝|か}ち！</h2></div>`}${news.length ? `<p class="newR">🎉 <b>新きろく！</b> ${news.map((k) => NW[k]).join('・')}</p>` : ''}${md.length ? `<p class="newR">🏅 <b>メダル</b> ${md.map((m) => `${m.icon} ${m.name}`).join('・')}</p>` : ''}${tn ? `<div class="tkB"><b>🎫 きっぷ ＋${tn}</b><span>${tk.map(([t, n]) => `${t} ${n}`).join('・')}</span><small>ぜんぶで ${th}まい。タイトルの「きっぷ」で とりかえられるよ</small></div>` : ''}${rankRows(game, r)}${
      leg
        ? `<div class="box legB"><h3>🗾 日本 ＋ 🌍 {世界|せかい} ＝ ぜんぶの たび</h3>${state.players
            .map((p) => ({ p, a: leg.worth[p.i], b: game.worth(p.i) }))
            .sort((x, y) => y.a + y.b - x.a - x.b)
            .map(
              (x, i) =>
                `<div>${i + 1}{位|い} ${faceImage(x.p.char)} ${money(x.a)} ＋ ${money(x.b)} ＝ <b>${money(x.a + x.b)}</b></div>`,
            )
            .join('')}</div>`
        : ''
    }<div style="width:100%;max-width:42em">${chart(
      state.players,
      state.players.map((p) => p.history),
    )}</div><h3 class="hd">👣 {旅|たび}の あしあと</h3><div class="foot4">${state.players.map((p) => `<div style="--c:${PLAYER_COLORS[p.i]}">${faceImage(p.char)}<b>${Math.round(p.km).toLocaleString('ja-JP')}km</b><small>${kmText(p.km)}</small><small>${board.id === 'world' ? '🌐 国' : '🗾 {県|けん}'} ${Object.keys(p.areas).length}・🚉 まち ${Object.keys(p.visited).length}・📌 ${p.n.ms}</small></div>`).join('')}</div><div class="prizes">${top1(
      (p) => p.arrived,
      ['🚩', 'もくてきち{賞|しょう}'].map(ruby),
      (v) => `${v}回 とうちゃく`,
    )}${top1(
      (p) => Object.keys(p.visited).length,
      ['🚂', 'たびびと{賞|しょう}'].map(ruby),
      (v) => `${v}の まち`,
    )}${top1(
      (p) => p.quizOk,
      ['❓', 'クイズ{賞|しょう}'].map(ruby),
      (v) => `${v}{問|もん} せいかい`,
    )}${top1(
      (p) => game.shopsOf(p.i).length,
      ['🏪', 'お店{賞|しょう}'].map(ruby),
      (v) => `${v}この お店`,
    )}</div>${best != null ? `<p class="ctr">いちばん もうかった お店：${board.shops[best].icon} ${ruby(board.shops[best].name)}（${nameWithKana(board.towns[board.shops[best].town])}）</p>` : ''}<div class="row"><button class="btn" data-go="title" data-snd="back">タイトルへ</button><button class="btn sun" data-go="zukan">📔 ずかん</button><button class="btn sun" data-trip>🖨️ {旅|たび}の しおり</button>${state.map === 'japan' && !state.regions && !leg ? '<button class="btn blue big" data-abroad>✈️ このまま {世界|せかい}へ<small class="b">お金の {一部|いちぶ}と カプセルを もって いける</small></button>' : ''}<button class="btn red big" data-again>もう一回</button></div>${playLogs()[0]?.over && state.players.some((p) => p.human) ? '<div class="row"><button class="btn wtB" data-wat>👀 おうちの 人へ：{遊|あそ}びの ようす</button></div>' : ''}`,
    'solid over',
  );
  s.onclick = (e) => {
    const b = e.target.closest('[data-go]');
    if (b) go(b.dataset.go);
    else if (e.target.closest('[data-again]')) again();
    else if (e.target.closest('[data-abroad]')) abroad();
    else if (e.target.closest('[data-trip]')) openTripSheet(board.mapData, trip);
    else if (e.target.closest('[data-wat]')) showPlayLog();
  };
}
