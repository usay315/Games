// じぶんのえきを作る：地図をタップ→名前→お店 3つ。3つまで端末におぼえて、つぎのたびから地図にのる
import { $, $$, ruby, htmlToElement, money, sheet, mapPaths } from './dom.js';
import { CONFIG } from '../config.js';
import { segmentButtons, onSegment, loadMapShape } from './panels.js';
import { areaName } from './cards.js';
import { myTowns, saveMyTown, deleteMyTown, checkMedals, cleanName } from '../save/profile.js';

// お店のえらびかた：絵をえらぶと、名前と種類が入る（名前はかえられる）
export const SHOP_ICONS = [
  ['🍞', 'パンや', 'food'],
  ['🍰', 'ケーキや', 'food'],
  ['🍜', 'ラーメンや', 'food'],
  ['🍦', 'アイスや', 'food'],
  ['🍣', 'おすしや', 'food'],
  ['🍬', 'だがしや', 'food'],
  ['🍎', 'りんごえん', 'farm'],
  ['🍓', 'いちごえん', 'farm'],
  ['🐄', 'ぼくじょう', 'farm'],
  ['🌻', 'お花ばたけ', 'farm'],
  ['🐟', 'さかなや', 'fish'],
  ['🎣', 'つりぼり', 'fish'],
  ['📚', 'ほんや', 'make'],
  ['🧸', 'おもちゃや', 'make'],
  ['👕', 'ふくや', 'make'],
  ['🏭', 'こうじょう', 'make'],
  ['⚽', 'サッカーじょう', 'sight'],
  ['🎾', 'テニスコート', 'sight'],
  ['🏊', 'プール', 'sight'],
  ['🎡', 'ゆうえんち', 'sight'],
  ['🦁', 'どうぶつえん', 'sight'],
  ['🏰', 'おしろ', 'sight'],
  ['♨️', 'おんせん', 'sight'],
  ['🎵', 'おんがくホール', 'sight'],
  ['🔭', 'プラネタリウム', 'tech'],
  ['🤖', 'ロボットや', 'tech'],
  ['🚀', 'ロケットきち', 'tech'],
  ['🚲', 'じてんしゃや', 'tech'],
  ['🎮', 'ゲームや', 'tech'],
  ['🏫', '学校', 'tech'],
];
const SIZE = [
  [1, '小'],
  [2, '中'],
  [3, '大'],
  [4, 'とくだい'],
];
const okShop = (s) => (s === '学校' || s === 'お花ばたけ' ? s : cleanName(s, 10));

const inPoly = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) {
      c = !c;
    }
  }
  return c;
};
export function areaAt(mapData, geo, lon, lat) {
  for (const a of mapData.areas) for (const p of geo.areas[a.geo] || []) if (inPoly(lon, lat, p[0])) return a;
  return null;
}

export async function showMyTown(go, { load, show, top }) {
  const l = myTowns();
  const s = show(
    `${top('🏠 じぶんの えき')}<div class="box" style="max-width:40em;width:100%"><p class="ctr" style="margin:.2em">地図の すきな ところに、自分の えきと お店を 作ろう。つぎの たびから、ほんとうに 行けるよ。</p><div class="mineL">${[
      0, 1, 2,
    ]
      .map((i) => {
        const t = l[i];
        return t
          ? `<div class="shop"><span class="ei">🏠</span><div><div class="nm">${t.name}</div><div class="nf">${t.map === 'world' ? ruby('🌍 {世界|せかい}') : '🗾 日本'}・${t.shops.map((x) => x[0]).join(' ')}</div></div><button class="btn" data-ed="${i}">なおす</button></div>`
          : i === l.length
            ? '<button class="btn sun big" data-new>＋ 新しく 作る</button>'
            : '';
      })
      .join('')}</div></div>`,
    'solid',
  );
  s.onclick = (e) => {
    if (e.target.closest('[data-go]')) return go('title');
    const d = e.target.closest('[data-ed]');
    if (d) return edit(go, { load, show, top }, l[+d.dataset.ed]);
    if (e.target.closest('[data-new]')) edit(go, { load, show, top }, null);
  };
}
async function edit(go, U, old, map = old?.map || 'japan') {
  const mapData = await U.load(map);
  const geo = await loadMapShape(map);
  const W = map === 'world';
  const k = W ? 1 : 0.81;
  const sh = (lon) => (W && lon < -30 ? lon + 360 : lon);
  const t =
    old && old.map === map
      ? structuredClone(old)
      : {
          id: `my${Date.now().toString(36)}`,
          mine: true,
          map,
          area: null,
          name: old?.name || '',
          kana: '',
          lon: 0,
          lat: 0,
          shops: [
            ['🍞', 'パンや', 'food', 1],
            ['📚', 'ほんや', 'make', 2],
            ['🎡', 'ゆうえんち', 'sight', 3],
          ],
        };
  const { full, path } = mapPaths(mapData, geo);
  let view = [...full];
  const s = U.show(
    `${U.top('🏠 えきを 作る')}<div class="mineE"><div class="box"><h3>1. ばしょを タップ</h3>${
      old
        ? ''
        : segmentButtons(
            'map',
            [
              ['japan', '🗾 日本'],
              ['world', '🌍 {世界|せかい}'],
            ],
            map,
          )
    }<div class="mMap"><svg role="img" aria-label="地図"><g fill="#8fd07a" stroke="#fff">${path}</g><g class="pin" fill="#ff4d5a" stroke="#fff"></g></svg><button class="btn" data-out hidden>🔍 ぜんぶ</button></div><p class="ctr" id="mWhere"></p></div><div class="box"><h3>2. えきの 名前</h3><input class="inp" data-name maxlength="12" placeholder="ひらがな・カタカナ" autocomplete="off" autocapitalize="off" spellcheck="false"><h3>3. お店 3つ</h3><div class="shops" id="mShops"></div><div class="row">${old ? '<button class="btn" data-del>この えきを けす</button>' : ''}<button class="btn red big" data-ok>できた！</button></div><p class="ctr ngT" id="mErr"></p></div></div>`,
    'solid',
  );
  const svg = $('.mMap svg', s);
  const pin = $('.pin', s);
  const nameI = $('[data-name]', s);
  nameI.value = t.name;
  function drawMap() {
    svg.setAttribute('viewBox', view.join(' '));
    const u = view[2] / 100;
    $('g', svg).setAttribute('stroke-width', u * 0.25);
    $$('path[data-a]', svg).forEach((p) => p.setAttribute('fill', p.dataset.a === t.area ? '#ffd23f' : '#8fd07a'));
    const x = sh(t.lon) * k;
    const y = -t.lat;
    pin.innerHTML = t.area
      ? `<path d="M${x} ${y}l${-u * 2} ${-u * 4}h${u * 4}Z" stroke-width="0"/><circle cx="${x}" cy="${y - u * 5}" r="${u * 3}" stroke-width="${u * 0.6}"/>`
      : '';
    $('[data-out]', s).hidden = view[2] === full[2];
    const a = mapData.areas.find((q) => q.id === t.area);
    $('#mWhere').innerHTML = a
      ? ruby(`<b>${areaName(a)}</b>に 作るよ${view[2] === full[2] ? '' : '。タップで 少し ずらせる'}`)
      : 'まずは 大きな 地図を タップしてね';
  }
  function drawShops() {
    $('#mShops').innerHTML = t.shops
      .map(
        (x, i) =>
          `<div class="shop mShop"><button class="btn" data-ic="${i}" aria-label="絵を かえる">${x[0]}</button><input class="inp" data-sn="${i}" maxlength="14" value="${x[1]}" autocomplete="off" spellcheck="false">${segmentButtons(`sz${i}`, SIZE, x[3])}<small>${money(CONFIG.shop.price[x[3]])}</small></div>`,
      )
      .join('');
  }
  svg.addEventListener('click', (e) => {
    const m = svg.getScreenCTM().inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    let lon = p.x / k;
    if (lon > 180) lon -= 360;
    const lat = -p.y;
    let a = areaAt(mapData, geo, lon, lat);
    if (!a) {
      const near = $$('path[data-a]', svg)
        .map((q) => {
          const b = q.getBBox();
          const dx = Math.max(b.x - p.x, 0, p.x - b.x - b.width);
          const dy = Math.max(b.y - p.y, 0, p.y - b.y - b.height);
          return { q, d: Math.hypot(dx, dy) };
        })
        .sort((x, y) => x.d - y.d)[0];
      if (view[2] !== full[2] || near.d > view[2] * 0.02) return;
      a = mapData.areas.find((q) => q.id === near.q.dataset.a);
      const T = mapData.towns.find((q) => q.area === a.id);
      lon = T.lon + 0.12;
      lat2(T.lat + 0.12);
    } else lat2(lat);
    function lat2(v) {
      t.area = a.id;
      t.lon = +lon.toFixed(3);
      t.lat = +v.toFixed(3);
    }
    if (view[2] === full[2]) {
      const b = $(`path[data-a="${a.id}"]`, svg).getBBox();
      const w = Math.max(b.width * 1.5, W ? 22 : 3);
      const h = Math.max(b.height * 1.5, (w * full[3]) / full[2]);
      const ww = Math.min(full[2] * 0.7, Math.max(w, (h * full[2]) / full[3]));
      const x = sh(t.lon) * k;
      view = [x - ww / 2, -t.lat - (ww * full[3]) / full[2] / 2, ww, (ww * full[3]) / full[2]];
    }
    drawMap();
  });
  drawMap();
  drawShops();
  onSegment(s, (q, v) => {
    if (q === 'map') return edit(go, U, null, v);
    const i = +q.slice(2);
    t.shops[i][3] = +v;
    $$('.mShop small', s)[i].textContent = money(CONFIG.shop.price[+v]);
  });
  s.addEventListener('change', (e) => {
    if ('name' in e.target.dataset) {
      t.name = cleanName(e.target.value);
      e.target.value = t.name;
    } else if (e.target.dataset.sn) {
      const i = +e.target.dataset.sn;
      t.shops[i][1] = okShop(e.target.value) || SHOP_ICONS.find((x) => x[0] === t.shops[i][0])[1];
      e.target.value = t.shops[i][1];
    }
  });
  s.addEventListener('click', (e) => {
    if (e.target.closest('[data-go]')) return go('mine');
    if (e.target.closest('[data-out]')) {
      view = [...full];
      return drawMap();
    }
    const ic = e.target.closest('[data-ic]');
    if (ic) {
      const i = +ic.dataset.ic;
      const p = sheet(
        $('#panel'),
        `<h2 class="ctr">どんな お店？</h2><div class="icG">${SHOP_ICONS.map(([c, n], j) => `<button data-j="${j}"><i>${c}</i>${n}</button>`).join('')}</div>`,
      );
      p.veil.onclick = p.close;
      p.el.onclick = (q) => {
        const j = q.target.closest('[data-j]')?.dataset.j;
        if (j == null) return;
        const [c, n, cat] = SHOP_ICONS[+j];
        t.shops[i] = [c, n, cat, t.shops[i][3]];
        p.close();
        drawShops();
      };
      return;
    }
    const del = e.target.closest('[data-del]');
    if (del) {
      if (!del.dataset.sure) {
        del.dataset.sure = 1;
        del.textContent = '本当に けす？';
        del.classList.add('red');
        return;
      }
      deleteMyTown(t.id);
      return go('mine');
    }
    if (e.target.closest('[data-ok]')) {
      t.name = cleanName(nameI.value);
      const err = !t.area
        ? '地図で ばしょを えらんでね'
        : !t.name
          ? 'えきの 名前を 入れてね'
          : [...mapData.towns, ...myTowns().filter((q) => q.id !== t.id)].some((q) => q.name === t.name)
            ? 'その 名前の まちは もう あるよ'
            : '';
      if (err) {
        $('#mErr').textContent = err;
        return;
      }
      Object.assign(t, { kana: t.name, fact: `「${t.name}」は、自分で 作った えき。`, hint: 'だれかが 作った えき' });
      saveMyTown(t);
      checkMedals();
      go('mine');
    }
  });
}
export { htmlToElement };
