// 旅のしおり：1回の遊びを A4の 1まいに（通った道・行ったまち・買ったお店・聞いた話・書きこむところ）。白紙の白地図も印刷できる
// ・紙の大きさはぜんぶ --mm（1ミリ）で書く：画面では小さく見せ、印刷では本物の 1mm
// ・きろくはこのきかいの中だけ（さいきんの 5回）
import { $, ruby, nameWithKana, faceImage, htmlToElement, money, mapPaths } from './dom.js';
import { CHARACTERS, PLAYER_COLORS } from '../characters.js';
import { CONFIG } from '../config.js';
import { withKana } from '../rules/quiz.js';
import { segmentButtons, onSegment, loadMapShape } from './panels.js';
import { storyOf, STORY_KINDS } from '../rules/shop-stories.js';
import { recentTrips } from '../save/profile.js';
import { trailLines } from '../rules/trip.js';

// ---------- 地図 ----------
const XY = (map, k) => (t) => [(map === 'world' && t.lon < -30 ? t.lon + 360 : t.lon) * k, -t.lat];
export function tripMap(mapData, geo, tr) {
  const { full, path, dots, k } = mapPaths(mapData, geo);
  const W = mapData.id === 'world';
  const u = full[2] / 190;
  const xy = XY(mapData.id, k);
  const T = Object.fromEntries([...mapData.towns, ...tr.custom].map((t) => [t.id, t]));
  const A = Object.fromEntries(mapData.areas.map((a) => [a.id, a]));
  const col = Object.fromEntries(mapData.regions.map((r) => [r.id, r.color]));
  const who = tr.p.some((p) => p.h) ? tr.p.filter((p) => p.h) : tr.p;
  const been = new Set(who.flatMap((p) => p.a));
  const sky = new Set(
    mapData.links.filter((l) => l[2] === 'air' || l[2] === 'ship').map(([a, b]) => [a, b].sort().join()),
  );
  const L = tr.p
    .map((p, i) => {
      const l = trailLines(p.t, T, xy, W ? 360 : 0, (i - (tr.p.length - 1) / 2) * u * 0.55, (a, b) =>
        sky.has([a, b].sort().join()),
      );
      const c = PLAYER_COLORS[i];
      return `<g fill="none" stroke="${c}" stroke-width="${u * (p.h ? 0.8 : 0.5)}" stroke-linecap="round" opacity="${p.h ? 1 : 0.55}"><path d="${l.land}"/><path d="${l.air}" stroke-dasharray="${u * 1.6} ${u * 1.3}"/></g>`;
    })
    .join('');
  const F = tr.p
    .flatMap((p, i) => p.won.map((w, n) => ({ t: T[w], c: PLAYER_COLORS[i], n: n + 1, h: p.h })))
    .filter((x) => x.t && x.h);
  const r = u * 2;
  const seen = {};
  const flags = F.map((x) => {
    const [px, py] = xy(x.t);
    const s = (seen[x.t.id] = (seen[x.t.id] || 0) + 1) - 1;
    return `<g transform="translate(${(px + s * r * 1.9).toFixed(2)} ${(py - r * 1.6).toFixed(2)})"><path d="M0 ${r * 1.6}L${-r * 0.55} ${r * 0.7}H${r * 0.55}Z" fill="${x.c}"/><circle r="${r}" fill="#fff" stroke="${x.c}" stroke-width="${u * 0.6}"/><text y="${r * 0.42}" font-size="${r * 1.25}" text-anchor="middle" fill="#14213a">${x.n}</text></g>`;
  }).join('');
  return `<svg viewBox="${full.join(' ')}" role="img" aria-label="通った 道の 地図"><g stroke="#a9a28c" stroke-width="${u * 0.25}" stroke-linejoin="round">${(path + dots).replace(/data-a="([^"]+)"/g, (m, id) => `fill="${been.has(id) ? col[A[id].region] : '#fff'}" fill-opacity="${been.has(id) ? 0.38 : 1}"`).replace(/<path {2}/g, '<path fill="#f1eee4" ')}</g>${L}${flags}</svg>`;
}

// ---------- しおりの紙 ----------
export function tripSheet(mapData, geo, tr) {
  const W = tr.map === 'world';
  const key = (q) => {
    const [t, i] = q.split(':');
    const T = mapData.towns.find((x) => x.id === t);
    const s = T?.shops[+i];
    return s ? { ...storyOf(mapData, t, s[1]), T, icon: s[0] } : null;
  };
  const who = tr.p.filter((p) => p.h);
  const says = [...new Set((who.length ? who : tr.p).flatMap((p) => p.y.slice(-2)))]
    .map(key)
    .filter((x) => x?.text)
    .slice(0, 2);
  const row = (p) => {
    const q = tr.p[p];
    const n = tr.p.length > 2 ? 3 : 8;
    return `<div class="pP" style="--c:${PLAYER_COLORS[p]}">${CHARACTERS[q.c] ? faceImage(q.c) : ''}<b>${q.n || CHARACTERS[q.c]?.name || ''}<small>${tr.coop ? '' : `${tr.rank.indexOf(p) + 1}{位|い}　`}${money(q.w)}</small></b><p>🚉 ${q.v}　${W ? '🌐 国' : '🗾 {県|けん}'} ${q.a.length}　🚩 ${q.won.length}回　🛤️ ${q.km.toLocaleString('ja-JP')}km　❓ ${q.q}{問|もん}</p><p class="pS">🏪 ${q.sn}こ${
      q.s.length
        ? `：${q.s
            .slice(0, n)
            .map(([i, t]) => `<span>${i}${t}</span>`)
            .join('')}${q.sn > n ? '…' : ''}`
        : ''
    }</p></div>`;
  };
  return `<div class="paper ${W ? 'pW' : 'pJ'}"><div class="pH"><h1>🚂 ${W ? '{世界|せかい}' : '日本'}の {旅|たび}の しおり</h1><span>${tr.d}　${tr.years}年の {旅|たび}${tr.part ? '（ちほう）' : ''}<br>名前 <u></u></span></div>
<div class="pM"><div class="pMap">${tripMap(mapData, geo, tr)}<small>線：通った 道（点線は 空と 海）　①の 数：もくてきちに {着|つ}いた じゅん<br>🚉 まち　${W ? '🌐 国' : '🗾 {県|けん}'}　🚩 一番のり　🛤️ きょり　❓ クイズ　🏪 お店</small></div><div class="pPs">${tr.rank.map(row).join('')}</div></div>
${says.length ? `<div class="pY"><h2>💡 この {旅|たび}で 聞いた 話</h2>${says.map((x) => `<p><b>${x.icon} ${withKana(x.T.name, x.T.kana)}の「${x.name}」</b>${x.text}</p>`).join('')}</div>` : ''}
<div class="pW2"><div class="pQ"><div><b>いちばん 楽しかった まち</b><i></i></div><div><b>本当に 行って みたい まち</b><i></i></div><div class="big"><b>行ったら したい こと・食べたい もの</b><i></i><i></i></div><div class="big"><b>おぼえた こと</b><i></i><i></i></div></div><div class="pD"><b>{絵|え}を かこう</b></div></div>
<div class="pF">${CONFIG.title}　${CONFIG.sub}　／　お店の ねだんや お金は ゲームの 数字です</div></div>`;
}

// ---------- 白紙の白地図 ----------
export const isNearEurope = (t) => !(t.area === 'russia' && t.lon > 60); // ヨーロッパを大きく出すとき、ロシアの東のまちは数えない（数えると、ほかの国がつぶのようになる）
const center = (ps, add, k) => {
  let best = null;
  for (const p of ps) {
    const r = p[0];
    let a = 0;
    let x = 0;
    let y = 0;
    for (let i = 0; i < r.length - 1; i++) {
      const c = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
      a += c;
      x += (r[i][0] + r[i + 1][0]) * c;
      y += (r[i][1] + r[i + 1][1]) * c;
    }
    if (Math.abs(a) < 1e-9) continue;
    if (!best || Math.abs(a) > best.a) best = { a: Math.abs(a), x: x / (3 * a), y: y / (3 * a) };
  }
  return best && [(best.x + add(best.x)) * k, -best.y];
};
export function blankMapSheet(mapData, geo, part = '', ans = false) {
  const W = mapData.id === 'world';
  const { full, path, dots, k } = mapPaths(mapData, geo);
  const reg = mapData.regions.find((r) => r.id === part);
  const L = mapData.areas.filter((a) => !part || a.region === part);
  const num = !W || !!part;
  const add = (x) => (W && x < -30 ? 360 : 0);
  const xy = XY(mapData.id, k);
  const at = (a) => {
    const t = mapData.towns.find((q) => q.area === a.id);
    const ps = geo.areas[a.geo];
    return (a.id !== 'russia' && ps && center(ps, add, k)) || (t && xy(t));
  };
  const P = L.map(at);
  let v = full;
  if (part) {
    const pts = mapData.towns
      .filter((t) => L.some((a) => a.id === t.area) && isNearEurope(t))
      .map(xy)
      .concat(P.filter(Boolean));
    const X = pts.map((q) => q[0]);
    const Y = pts.map((q) => q[1]);
    const m = W ? 9 : 0.9;
    const x = Math.min(...X) - m;
    const y = Math.min(...Y) - m;
    v = [x, y, Math.max(...X) - x + m, Math.max(...Y) - y + m];
  }
  const n = L.length;
  const inn = new Set(L.map((a) => a.id));
  const draw = (b, h) => {
    const mm = Math.max(b[2] / 190, b[3] / h);
    const f = mm * (n > 30 ? 2.5 : 3.1);
    return `<svg viewBox="${b.map((q) => q.toFixed(2)).join(' ')}" style="height:calc(var(--mm) * ${Math.min(h, b[3] / mm).toFixed(1)})" role="img" aria-label="白地図"><g stroke="#6d6a5f" stroke-width="${mm * 0.28}" stroke-linejoin="round" fill="#fff">${(path + dots).replace(/data-a="([^"]+)"/g, (m, id) => (inn.has(id) ? '' : 'fill="#ecebe6"'))}</g>${num ? P.map((p, i) => (p ? `<text x="${p[0].toFixed(2)}" y="${(p[1] + f * 0.36).toFixed(2)}" font-size="${f.toFixed(3)}" text-anchor="middle" fill="#14213a" stroke="#fff" stroke-width="${f * 0.28}" paint-order="stroke" stroke-linejoin="round">${i + 1}</text>` : '')).join('') : ''}</svg>`;
  };
  const cols = n > 30 ? 4 : n > 14 ? 3 : 2;
  const rows = Math.ceil(n / cols);
  const h = 220 - rows * (n > 30 ? 6 : 8);
  return `<div class="paper pB"><div class="pH"><h1>🗺️ ${W ? '{世界|せかい}' : '日本'}の 白{地図|ちず}${reg ? `（${reg.name}）` : ''}${ans ? '　答え' : ''}</h1><span>月　　日<br>名前 <u></u></span></div><p class="pT">${num ? `${W ? '国' : '{都道府県|とどうふけん}'}の 名前を {番号|ばんごう}の ところに 書こう。通った ところに 色を ぬろう。` : '通った 国や 知って いる 国に 色を ぬろう。海の 名前も 書けるかな？'}</p>${W && !part ? `${draw([-26, -72, 178, 112], 116)}${draw([112, -72, 218, 126], 112)}` : W || part ? draw(v, h) : `<div class="pI">${draw([128.2 * k, -45.7, 18.2 * k, 15.7], h)}<div>${draw([122.6 * k, -30.1, 9 * k, 6.3], 46)}</div></div>`}${num ? `<ol class="pN" style="--n:${cols};--r:${rows};--h:${n > 30 ? 6 : 8}">${L.map((a, i) => `<li><b>${i + 1}</b><span>${ans ? nameWithKana(a) : ''}</span></li>`).join('')}</ol>` : ''}<div class="pF">${CONFIG.title}　${CONFIG.sub}</div></div>`;
}

// ---------- 見る・印刷する（いまの画面の上にかさねる） ----------
const app = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function openPrintView(title, draw, tools = '') {
  // draw：紙（.paper）を 1まいいじょうかえす
  const s = htmlToElement(
    `<section class="scr solid shi"><div class="topBar"><button class="btn" data-x data-snd="back">◀ もどる</button><h1>${title}</h1><button class="btn sun" data-pr>🖨️ {印刷|いんさつ}</button></div>${tools}<div class="pBs"></div><p class="sub ctr">A4の <b class="pNum">1</b>まいに 入ります。${app() ? 'この {画面|がめん}から {印刷|いんさつ} できない ときは、{画面|がめん}の {写真|しゃしん}（スクリーンショット）を とって ください。' : '{印刷|いんさつ}の {画面|がめん}が 出ない ときは、{画面|がめん}の {写真|しゃしん}（スクリーンショット）を とって ください。'}</p></section>`,
  );
  const box = $('.pBs', s);
  const put = () => {
    const t = document.createElement('template');
    t.innerHTML = ruby(draw());
    const L = [...t.content.children];
    $('#paper')?.remove();
    const p = document.createElement('div');
    p.id = 'paper';
    p.append(...L.map((x) => x.cloneNode(true)));
    document.body.append(p);
    box.replaceChildren(
      ...L.map((x) => {
        const b = document.createElement('div');
        b.className = 'pBox';
        b.append(x);
        return b;
      }),
    );
    $('.pNum', s).textContent = L.length;
  };
  const close = () => {
    $('#paper')?.remove();
    s.remove();
  };
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) close();
    else if (e.target.closest('[data-pr]')) print();
  });
  $('#screen').append(s);
  put();
  return { s, put, close };
}
export async function openTripSheet(mapData, tr) {
  const geo = await loadMapShape(tr.map);
  return openPrintView('📔 {旅|たび}の しおり', () => tripSheet(mapData, geo, tr));
}
export async function openBlankMap(mapData) {
  const geo = await loadMapShape(mapData.id);
  const st = { part: '', ans: 'no' };
  const o = openPrintView(
    '🗺️ 白{地図|ちず}の 紙',
    () => blankMapSheet(mapData, geo, st.part, st.ans === 'yes'),
    `<div class="box shiT"><div class="opt"><span>はんい</span>${segmentButtons('part', [['', 'ぜんぶ'], ...mapData.regions.map((r) => [r.id, r.name])], '')}</div><div class="opt"><span>答え</span>${segmentButtons(
      'ans',
      [
        ['no', 'なし'],
        ['yes', '答えも 出す'],
      ],
      'no',
    )}</div></div>`,
  );
  onSegment(o.s, (k, v) => {
    st[k] = v;
    o.put();
  });
  return o;
}
export const tripList = () =>
  recentTrips()
    .map(
      (t, i) =>
        `<button class="sv" data-trip="${i}"><b>📔 ${t.map === 'world' ? '{世界|せかい}' : '日本'}の {旅|たび}</b><span>${t.p.map((p) => (CHARACTERS[p.c] ? faceImage(p.c) : '')).join('')}</span><small>${t.d}　${t.years}年の {旅|たび}</small></button>`,
    )
    .join('');
