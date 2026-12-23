// 自由研究ノート：さいきんのしおり・白地図・たしかめる紙を、ひょうしつきの 1さつにして 1回で印刷する
// ・ゲームで聞いた話を「本当かな？」と本や地図でたしかめるところまでを、1さつの中に入れる（写すだけでおわらない）
import { $, mapPaths } from './dom.js';
import { CONFIG } from '../config.js';
import { withKana } from '../rules/quiz.js';
import { segmentButtons, onSegment, loadMapShape } from './panels.js';
import { storyOf, STORY_KINDS } from '../rules/shop-stories.js';
import { recentTrips } from '../save/profile.js';
import { tripSheet, blankMapSheet, openPrintView } from './trip-sheet.js';

const mine = (tr) => (tr.p.some((p) => p.h) ? tr.p.filter((p) => p.h) : tr.p);
const place = (m) => (m === 'world' ? '{世界|せかい}' : '日本');
const foot = (n, all) => `<div class="pF">${CONFIG.title}　${CONFIG.sub}　／　${n}／${all}ページ</div>`;
// ぜんぶの旅を合わせて：通った県・国をぬった地図
export function visitedMap(mapData, geo, L) {
  const { full, path, dots } = mapPaths(mapData, geo);
  const A = Object.fromEntries(mapData.areas.map((a) => [a.id, a]));
  const col = Object.fromEntries(mapData.regions.map((r) => [r.id, r.color]));
  const been = new Set(L.flatMap((t) => mine(t).flatMap((p) => p.a)));
  const n = mapData.areas.filter((a) => been.has(a.id)).length;
  return {
    n,
    all: mapData.areas.length,
    svg: `<svg viewBox="${full.join(' ')}" role="img" aria-label="通った ところの 地図"><g stroke="#a9a28c" stroke-width="${full[2] * 0.0014}" stroke-linejoin="round" fill="#fff">${(path + dots).replace(/data-a="([^"]+)"/g, (m, id) => (been.has(id) ? `fill="${col[A[id].region]}"` : ''))}</g></svg>`,
  };
}
// 聞いた話：さいごに聞いたものから、しゅるいとまちがちがうものをえらぶ
export function questionSeeds(L, Ds, n = 4) {
  const all = L.flatMap((t) =>
    mine(t)
      .flatMap((p) => p.y)
      .map((q) => {
        const [id, i] = q.split(':');
        const mapData = Ds[t.map];
        const T = mapData.towns.find((x) => x.id === id);
        const s = T?.shops[+i];
        const w = s && storyOf(mapData, id, s[1]);
        return w && { ...w, T, icon: s[0], k: `${t.map}|${q}` };
      }),
  ).filter(Boolean);
  const uniq = [...new Map(all.map((x) => [x.k, x])).values()].reverse();
  const out = [];
  const kinds = new Set();
  const towns = new Set();
  for (const ok of [(x) => !kinds.has(x.kind) && !towns.has(x.town), (x) => !towns.has(x.town), () => true]) {
    for (const x of uniq) {
      if (out.length < n && !out.includes(x) && ok(x)) {
        kinds.add(x.kind);
        towns.add(x.town);
        out.push(x);
      }
    }
  }
  return out; // しゅるいもまちもちがう→まちがちがう→のこり
}
const lines = (n) => '<i></i>'.repeat(n);

export function notebookPages(L, Ds, geos, { maps = [] } = {}) {
  const all = L.length + maps.length + 2;
  const state = Object.fromEntries(
    [...new Set(L.map((t) => t.map))].map((m) => [
      m,
      visitedMap(
        Ds[m],
        geos[m],
        L.filter((t) => t.map === m),
      ),
    ]),
  );
  const P = L.flatMap(mine);
  const sum = (f) => P.reduce((n, p) => n + f(p), 0);
  const heard = questionSeeds(L, Ds);
  let n = 1;
  const toc = [
    ...L.map((t) => `📔 ${place(t.map)}の {旅|たび}（${t.d}）`),
    ...maps.map((m) => `🗺️ ${place(m)}の 白{地図|ちず}`),
    '🔎 たしかめよう・まとめ',
  ];
  const cover = `<div class="paper pC"><div class="pCt"><small>{自由研究|じゆうけんきゅう} ノート</small><h1>ゲームの {旅|たび}で 見つけた<br>${Object.keys(state).length > 1 ? '日本と {世界|せかい}' : place(L[0].map)}の まち</h1></div>
<div class="pCn"><span>学校 <u></u></span><span><u class="s"></u>年 <u class="s"></u>組</span><span>名前 <u></u></span><span>作った 日 <u></u></span></div>
<div class="pCm">${Object.entries(state)
    .map(
      ([m, x]) =>
        `<div class="${m === 'world' ? 'w' : ''}">${x.svg}<b>${place(m)}：${x.n}／${x.all}の ${m === 'world' ? '国' : '{都道府県|とどうふけん}'}を {通|とお}った</b></div>`,
    )
    .join('')}</div>
<p class="pCs">📔 ${L.length}回の {旅|たび}を 合わせて　🚉 まち ${sum((p) => p.v)}　🛤️ ${sum((p) => p.km).toLocaleString('ja-JP')}km　❓ クイズ ${sum((p) => p.q)}{問|もん} せいかい　🏪 お店 ${sum((p) => p.sn)}こ</p>
<div class="pCw"><b>しらべようと 思った わけ</b>${lines(3)}</div>
<div class="pCc"><b>もくじ</b>${toc.map((t, i) => `<p><span>${t}</span><em>${i + 2}</em></p>`).join('')}</div>${foot(n++, all)}</div>`;
  const re = (html) =>
    html.replace(
      /(<div class="pF">[^<]*)<\/div>(\s*<\/div>)$/,
      (m, a, b) => `${a}　／　${n++}／${all}ページ</div>${b}`,
    ); // しおり・白地図の下にもページの数を
  const body = [
    ...L.map((t) => re(tripSheet(Ds[t.map], geos[t.map], t))),
    ...maps.map((m) => re(blankMapSheet(Ds[m], geos[m]))),
  ];
  const last = `<div class="paper pE"><div class="pH"><h1>🔎 たしかめよう・まとめ</h1><span>月　　日<br>名前 <u></u></span></div>
${heard.length ? `<p class="pT">ゲームで 聞いた 話は 本当かな？ 本や {地図帳|ちずちょう}、まちの ホームページで たしかめよう。</p><div class="pEs">${heard.map((x) => `<div><b>${STORY_KINDS[x.kind][0]} ${withKana(x.T.name, x.T.kana)}の「${x.icon}${x.name}」</b><p>${x.text}</p><p class="ck">□ 本当だった　□ 少し ちがった　□ まだ わからない　／　見た もの：<u></u></p></div>`).join('')}</div>` : '<p class="pT">まちの お店で「なぜ ここ？」を おすと、しらべる たねに なる 話が 聞けるよ。</p>'}
<div class="pEw">${[
    ['わかった こと', 3],
    ['なぜだと 思う？', 3],
    ['もっと しらべたい こと', 2],
  ]
    .map(([t, k]) => `<div style="flex:${k}"><b>${t}</b>${lines(k)}</div>`)
    .join('')}</div>
<div class="pEb"><b>しらべるのに {使|つか}った もの</b><p>本の 名前・ページ／ホームページの 名前・見た 日／聞いた 人</p>${lines(3)}</div>${foot(all, all)}</div>`;
  return [cover, ...body, last];
}

export async function openNotebook(load) {
  const T = recentTrips();
  const st = {
    on: T.map(() => true),
    map: T.some((t) => t.map === 'world') ? (T.some((t) => t.map === 'japan') ? 'both' : 'world') : 'japan',
  };
  const need = ['japan', 'world'];
  const [Ds, geos] = [{}, {}];
  await Promise.all(
    need.map(async (m) => {
      [Ds[m], geos[m]] = await Promise.all([load(m), loadMapShape(m)]);
    }),
  );
  const maps = () => ({ no: [], japan: ['japan'], world: ['world'], both: need })[st.map];
  const o = openPrintView(
    '📚 {自由研究|じゆうけんきゅう} ノート',
    () =>
      notebookPages(
        T.filter((_, i) => st.on[i]),
        Ds,
        geos,
        { maps: maps() },
      ).join(''),
    `<div class="box shiT"><div class="opt"><span>入れる しおり</span><div class="seg" data-pick>${T.map((t, i) => `<button data-p="${i}" class="on" aria-pressed="true">${t.map === 'world' ? '🌍' : '🗾'} ${t.d.replace(/^\d+\//, '')}</button>`).join('')}</div></div><div class="opt"><span>白{地図|ちず}</span>${segmentButtons(
      'map',
      [
        ['no', 'なし'],
        ['japan', '日本'],
        ['world', '{世界|せかい}'],
        ['both', 'どちらも'],
      ],
      st.map,
    )}</div></div>`,
  );
  onSegment(o.s, (k, v) => {
    st.map = v;
    o.put();
  });
  $('[data-pick]', o.s).addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    const i = +b.dataset.p;
    if (st.on[i] && st.on.filter(Boolean).length < 2) return;
    st.on[i] = !st.on[i];
    b.classList.toggle('on', st.on[i]);
    b.setAttribute('aria-pressed', st.on[i]);
    o.put();
  });
  return o; // 1つはかならずのこす
}
