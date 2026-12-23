// たびのずかん：まち・写真・お店・なかま・ごとうち・三大めぐり・カプセル・おまつり・国旗・メダル・記録（あつめたものは端末にのこる）
import { CONFIG, CATEGORY_NAME } from '../config.js';
import { ITEMS, LISTED_ITEMS } from '../rules/items.js';
import { CHARACTERS } from '../characters.js';
import {
  $,
  ruby,
  nameWithKana,
  faceImage,
  htmlToElement,
  money,
  sheet,
  landmarkPhotoUrl,
  mapPaths,
  toast,
} from './dom.js';
import { sfx as SE } from '../sound/sound.js';
import { withKana } from '../rules/quiz.js';
import { segmentButtons, onSegment, landmarkCard, loadMapShape } from './panels.js';
import { localBody, friendBody, trioBody, areaName, townName } from './cards.js';
import { storyOf, storyBody } from '../rules/shop-stories.js';
import { tripList, openTripSheet, openBlankMap, isNearEurope } from './trip-sheet.js';
import { openNotebook } from './study-note.js';
import { realVisitDate, countRealVisits, setRealVisit, holdButtonHTML, onHold } from './real-visits.js';
import { recentTrips, checkMedals, store, zukan, records, medals, MEDALS, quizLog } from '../save/profile.js';

const TABS = [
  ['town', '📍 まち'],
  ['white', '🗺️ 白{地図|ちず}'],
  ['real', '🌟 本当に 行った'],
  ['mark', '📸 {写真|しゃしん}'],
  ['shop', '🏪 お店'],
  ['friend', '🐾 なかま'],
  ['local', '📖 ごとうち'],
  ['trio', '🗾 三大めぐり'],
  ['item', '💊 カプセル'],
  ['fest', '🏮 おまつり'],
  ['flag', '🚩 {国旗|こっき}'],
  ['medal', '🏅 メダル'],
  ['rec', '📜 きろく'],
];
// まえの版はお店を番号でおぼえていた→「まち:何番目」に直す（1回だけ）
export function repairShopKeys(mapData) {
  const z = zukan();
  const l = mapData.towns.flatMap((t) => t.shops.map((_, k) => `${mapData.id}:${t.id}:${k}`));
  let hit = false;
  for (const k of Object.keys(z.shops)) {
    const m = k.match(/^(\w+):(\d+)$/);
    if (!m || m[1] !== mapData.id) continue;
    hit = true;
    const n = l[+m[2]];
    if (n) z.shops[n] = (z.shops[n] || 0) + z.shops[k];
    delete z.shops[k];
  }
  if (hit) store.set('zukan', z);
}

export async function showZukan(
  go,
  { load, show, top },
  map = store.get('zmap', 'japan'),
  tab = store.get('ztab', 'town'),
) {
  const mapData = await load(map);
  repairShopKeys(mapData);
  if (tab === 'flag' && map !== 'world') tab = 'town';
  store.set('zmap', map);
  store.set('ztab', tab);
  const geo = tab === 'white' ? await loadMapShape(map) : null;
  const been = (id) =>
    z0.areas[`${map}:${id}`] || mapData.towns.some((t) => t.area === id && z0.towns[`${map}:${t.id}`]);
  const z0 = zukan();
  const z = z0;
  const A = Object.fromEntries(mapData.areas.map((a) => [a.id, a]));
  const T = Object.fromEntries(mapData.towns.map((t) => [t.id, t]));
  const key = (k) => `${map}:${k}`;
  const n = (l, kind, id) => l.filter((x) => z[kind][key(id(x))]).length;
  const count = {
    white: [mapData.areas.filter((a) => been(a.id)).length, mapData.areas.length],
    town: [n(mapData.towns, 'towns', (t) => t.id), mapData.towns.length],
    mark: [n(mapData.landmarks, 'marks', (m) => m.town), mapData.landmarks.length],
    shop: [
      Object.keys(z.shops).filter((k) => k.startsWith(`${map}:`)).length,
      mapData.towns.reduce((s, t) => s + t.shops.length, 0),
    ],
    friend: [n(mapData.friends || [], 'friends', (f) => f.town), mapData.friends?.length || 0],
    local: [n(mapData.events || [], 'locals', (e) => e.area), mapData.events?.length || 0],
    trio: [
      (mapData.trios || []).filter((t) => t.towns.every((q) => z.trios[key(`${t.id}:${q}`)])).length,
      mapData.trios?.length || 0,
    ],
    item: [LISTED_ITEMS.filter((k) => z.items[k]).length, LISTED_ITEMS.length],
    fest: [
      n(
        mapData.towns.filter((t) => t.fest),
        'fests',
        (t) => t.id,
      ),
      mapData.towns.filter((t) => t.fest).length,
    ],
    flag:
      map === 'world'
        ? [
            mapData.areas.filter((a) => mapData.towns.some((t) => t.area === a.id && z.towns[key(t.id)])).length,
            mapData.areas.length,
          ]
        : null,
    real: [countRealVisits(`${map}:`), mapData.towns.length],
    medal: [Object.keys(medals()).length, MEDALS.length],
    rec: null,
  }[tab];
  const s = show(
    `${top('📔 たびの ずかん')}<div class="zk"><div class="zkBar">${
      tab === 'medal' || tab === 'rec' || tab === 'item'
        ? ''
        : segmentButtons(
            'map',
            [
              ['japan', '🗾 日本'],
              ['world', '🌍 {世界|せかい}'],
            ],
            map,
          )
    }${count ? `<span class="zkN"><b class="okT">${count[0]}</b> ／ ${count[1]}<i><s style="width:${(count[0] / Math.max(1, count[1])) * 100}%"></s></i></span>` : ''}</div><div class="tabs" role="tablist">${TABS.filter(
      (t) => t[0] !== 'flag' || map === 'world',
    )
      .map(([id, t]) => `<button role="tab" data-tab="${id}" class="${id === tab ? 'on' : ''}">${t}</button>`)
      .join('')}</div><div class="zkB">${body()}</div></div>`,
    'solid',
  );
  {
    const t = $('.tabs', s);
    const o = $('.tabs .on', s);
    if (o) t.scrollLeft = o.offsetLeft - t.clientWidth / 2 + o.clientWidth / 2;
  }

  function byRegion(list, regionOf, cell, cls = 'zkGrid') {
    return mapData.regions
      .map((r) => {
        const l = list.filter((x) => regionOf(x) === r.id);
        return l.length
          ? `<h3><span class="badge" style="background:${r.color}">${ruby(r.name)}</span></h3><div class="${cls}">${l.map(cell).join('')}</div>`
          : '';
      })
      .join('');
  }
  function body() {
    if (tab === 'town') {
      return byRegion(
        mapData.towns,
        (t) => A[t.area].region,
        (t) => {
          const v = z.towns[key(t.id)];
          return `<button class="tn ${v ? '' : 'no'} ${v && realVisitDate(map, t.id) ? 'gold' : ''}" data-t="${t.id}">${v ? '<span class="stamp">✓</span>' : ''}${v ? nameWithKana(t) : '？？？'}<small>${ruby(areaName(A[t.area]))}</small></button>`;
        },
      );
    }
    if (tab === 'real') {
      return `<p class="sub">${ruby('じっさいに 行った ことが ある まちを、おうちの 人と いっしょに <b>金色</b>に しよう。{写真|しゃしん}や いまいる {場所|ばしょ}は {使|つか}わないよ。この きかいの 中だけに のこって、どこにも {送|おく}らない。')}</p>${byRegion(
        mapData.towns,
        (t) => A[t.area].region,
        (t) => {
          const d = realVisitDate(map, t.id);
          return `<button class="tn ${d ? 'gold' : ''}" data-re="${t.id}">${d ? '<span class="stamp">🌟</span>' : ''}${nameWithKana(t)}<small>${d || ruby(areaName(A[t.area]))}</small></button>`;
        },
      )}`;
    }
    if (tab === 'white') {
      const { full, path: ps, dots, k: k0 } = mapPaths(mapData, geo);
      const path = ps + dots;
      const col = Object.fromEntries(mapData.regions.map((r) => [r.id, r.color]));
      const W = map === 'world';
      return `<p class="sub">${ruby(`{通|とお}った ${W ? '国' : '{都道府県|とどうふけん}'}に 色が つくよ。ぜんぶ ぬれるかな？`)}</p><div class="wMap ${W ? 'w' : ''}"><svg viewBox="${full.join(' ')}" role="img" aria-label="白地図"><g stroke="${W ? '#c9c2ad' : '#9a9480'}" stroke-width="${full[2] * 0.0016}" stroke-linejoin="round" fill="${W ? '#efeadb' : '#fff'}">${path.replace(/data-a="([^"]+)"/g, (m, id) => `${m} fill="${been(id) ? col[A[id].region] : '#ffffff'}"`)}</g><g fill="#ffc21f" stroke="#7a4b00" stroke-width="${full[2] * 0.0016}" pointer-events="none">${mapData.towns
        .filter((t) => realVisitDate(map, t.id))
        .map(
          (t) =>
            `<circle cx="${((W && t.lon < -30 ? t.lon + 360 : t.lon) * k0).toFixed(2)}" cy="${(-t.lat).toFixed(2)}" r="${full[2] * 0.0075}"/>`,
        )
        .join(
          '',
        )}</g></svg></div><p class="ctr wI">${ruby('地図を タップ')}</p><div class="row"><button class="btn sun" data-blank>${ruby('🖨️ 白{地図|ちず}の 紙を {印刷|いんさつ}')}</button></div><div class="wR">${mapData.regions
        .map((r) => {
          const l = mapData.areas.filter((a) => a.region === r.id);
          const h = l.filter((a) => been(a.id)).length;
          return `<button class="btn" data-zm="${r.id}" style="background:${r.color}">🔍 ${ruby(r.name)} ${h}／${l.length}${h === l.length ? ' 🎉' : ''}</button>`;
        })
        .join('')}</div>`;
    }
    if (tab === 'mark') {
      return `<div class="zkP">${mapData.landmarks
        .map((m) => {
          const v = z.marks[key(m.town)];
          const t = T[m.town];
          return `<button class="${v ? '' : 'no'}" data-lm="${m.town}"><span class="ph2"><img src="${landmarkPhotoUrl(m.town)}" alt="" loading="lazy"></span><b>${v ? ruby(m.name) : '？？？'}</b><small>${v ? nameWithKana(t) : ruby(areaName(A[t.area]))}</small></button>`;
        })
        .join('')}</div>`;
    }
    if (tab === 'shop') {
      const l = mapData.towns.flatMap((t) => t.shops.map((x, k) => ({ t, x, v: z.shops[key(`${t.id}:${k}`)] })));
      const wn = (mapData.whys || []).length;
      const wh = Object.keys(z.whys).filter((k) => {
        const [m, id, i] = k.split(':');
        const s = m === map && mapData.towns.find((t) => t.id === id)?.shops[+i];
        return s && storyOf(mapData, id, s[1]);
      }).length;
      /* 後から消した話は数えない */ return `<p class="sub">買った お店が 色つきに なるよ。💡の お店は、タップで「なぜ ここ？」の 話が 読める（聞いた 話 <b>${wh}</b>／${wn}）。</p>${Object.keys(
        CATEGORY_NAME,
      )
        .map((c) => {
          const q = l.filter((o) => o.x[2] === c);
          const h = q.filter((o) => o.v).length;
          return `<h3><span class="badge">${ruby(CATEGORY_NAME[c])}</span><small>${h}／${q.length}</small></h3><div class="zkI">${q
            .map((o) => {
              const w = storyOf(mapData, o.t.id, o.x[1]);
              const g = w && z.whys[key(`${o.t.id}:${o.t.shops.indexOf(o.x)}`)];
              const tag = g ? 'button' : 'div';
              return `<${tag} class="${o.v ? '' : 'no'}" ${g ? `data-wy="${o.t.id}:${o.t.shops.indexOf(o.x)}"` : ''}><i>${o.x[0]}</i><b>${o.v || g ? ruby(o.x[1]) : '？？？'}</b><small>${nameWithKana(o.t)}</small>${g ? '<small class="wy">💡 なぜ？</small>' : ''}</${tag}>`;
            })
            .join('')}</div>`;
        })
        .join('')}`;
    }
    if (tab === 'friend') {
      return `<p class="sub">まちの お店を ぜんぶ 買うと、なかまに なって くれるよ。</p><div class="zkI big">${mapData.friends
        .map((f) => {
          const v = z.friends[key(f.town)];
          return `<button class="${v ? '' : 'no'}" data-fr="${f.town}"><i>${f.icon}</i><b>${v ? ruby(f.name) : '？？？'}</b><small>${nameWithKana(T[f.town])}</small></button>`;
        })
        .join('')}</div>`;
    }
    if (tab === 'local') {
      return `<p class="sub">その ${map === 'world' ? '国' : '{都道府県|とどうふけん}'}に 止まると、ときどき {出来事|できごと}に 出会えるよ。</p>${byRegion(
        mapData.events,
        (e) => A[e.area].region,
        (e) => {
          const v = z.locals[key(e.area)];
          return `<button class="${v ? '' : 'no'}" data-lo="${e.area}"><i>${e.icon}</i><b>${v ? e.name.replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>') : '？？？'}</b><small>${ruby(areaName(A[e.area]))}</small></button>`;
        },
        'zkI big',
      )}`;
    }
    if (tab === 'trio') {
      return `<p class="sub">ゲームで 3つの まちを めぐると、大きな ごほうびが あるよ。</p><div class="zkT">${mapData.trios
        .map((t) =>
          ruby(
            trioBody(
              t,
              T,
              t.towns.filter((q) => z.trios[key(`${t.id}:${q}`)]),
            ),
          ),
        )
        .join('')}</div>`;
    }
    if (tab === 'item') {
      return `<div class="items">${LISTED_ITEMS.map((id) => {
        const I = ITEMS[id];
        const v = z.items[id];
        return `<div class="item ${v ? '' : 'no'}"><span class="ei">${I.icon}</span><div><b>${v ? ruby(I.name) : '？？？'}</b><span>${v ? ruby(I.text) : 'まだ 手に 入れて いない'}</span></div></div>`;
      }).join('')}</div>`;
    }
    if (tab === 'fest') {
      return (
        `<p class="sub">おまつりの 月に その まちへ 行くと、お{祝|いわ}いの お金が もらえるよ。</p>`.replace(
          /\{([^|]+)\|([^}]+)\}/g,
          '<ruby>$1<rt>$2</rt></ruby>',
        ) +
        Array.from({ length: 12 }, (_, i) => ((i + 3) % 12) + 1)
          .map((m) => {
            const l = mapData.towns.filter((t) => t.fest?.m === m);
            return l.length
              ? `<h3><span class="badge">${m}月</span></h3><div class="zkI big">${l
                  .map((t) => {
                    const v = z.fests[key(t.id)];
                    return `<div class="${v ? '' : 'no'}"><i>🏮</i><b>${ruby(t.fest.name)}</b><small>${nameWithKana(t)}${v ? '　✓ 行った' : ''}</small></div>`;
                  })
                  .join('')}</div>`
              : '';
          })
          .join('')
      );
    }
    if (tab === 'flag') {
      return byRegion(
        mapData.areas,
        (a) => a.region,
        (a) => {
          const v = mapData.towns.some((t) => t.area === a.id && z.towns[key(t.id)]);
          return `<button class="${v ? '' : 'no'}" data-fl="${a.id}"><img src="${new URL(`../../img/flags/${a.iso2}.svg`, import.meta.url).href}" alt="" loading="lazy"><b>${v ? nameWithKana(a) : '？？？'}</b></button>`;
        },
        'zkF',
      );
    }
    if (tab === 'medal') {
      const m = medals();
      return `${`<p class="sub">メダルが ふえると、<b>汽車の 色</b>が ふえるよ（じゅんびの ところで えらべる）。</p>`.replace(
        '汽車',
        '<ruby>汽車<rt>きしゃ</rt></ruby>',
      )}<div class="zkI big md">${MEDALS.map((x) => {
        const v = m[x.id];
        const [a, b] = x.now();
        return `<div class="${v ? 'got' : 'no'}"><i>${x.icon}</i><b>${ruby(x.name)}</b><small>${ruby(x.text)}${v ? '' : `<br>${Math.min(a, b)}／${b}`}</small></div>`;
      }).join('')}</div>`;
    }
    const r = records();
    const q = quizLog();
    const who = (x) => `${CHARACTERS[x.char] ? faceImage(x.char) : ''}`;
    const best = Object.entries(r.best);
    const fav = Object.entries(z.towns)
      .sort((a, b) => b[1] - a[1])
      .filter(([k]) => k.startsWith(`${map}:`))
      .slice(0, 5)
      .map(([k, v]) => [T[k.split(':')[1]], v])
      .filter((x) => x[0]);
    const TOP = {
      arrived: ['🚩', 'もくてきちに {着|つ}いた', '回'],
      shops: ['🏪', 'もって いた お店', 'こ'],
      towns: ['📍', '行った まち', 'の まち'],
      quiz: ['❓', 'クイズ せいかい', '{問|もん}'],
      friends: ['🐾', 'いっしょの なかま', 'しゅるい'],
      km: ['🛤️', '{旅|たび}した きょり', 'km'],
      areas: ['🗾', '通った {県|けん}や 国', 'こ'],
      ms: ['📌', 'よりみち ミッション', 'こ'],
    };
    return (
      `${`<div class="facts3"><div><small>{遊|あそ}んだ 回数</small><b>${z.plays}回</b></div><div><small>1{位|い}に なった</small><b>${z.wins}回</b></div><div><small>クイズ せいかい</small><b>${q.ok}{問|もん}</b></div></div>`.replace(
        /\{([^|]+)\|([^}]+)\}/g,
        '<ruby>$1<rt>$2</rt></ruby>',
      )}<h3>🏆 さいこうの そうしさん</h3>${
        best.length
          ? `<div class="recL">${best
              .map(([k, v]) => {
                const [m, y] = k.split(':');
                return `<div>${who(v)}<b>${money(v.w)}</b><small>${m === 'world' ? ruby('{世界|せかい}') : '日本'}・${y}年　${v.name}　${v.d}</small></div>`;
              })
              .join('')}</div>`
          : ruby('<p class="sub">さいごまで {遊|あそ}ぶと ここに のこるよ。</p>')
      }` +
      `<h3>⭐ 1回の いちばん</h3><div class="recL">${Object.entries(TOP)
        .map(([k, [i, t, u]]) => {
          const v = r.top[k];
          return `<div class="${v ? '' : 'no'}"><i>${i}</i><b>${v ? `${v.v}${ruby(u)}` : 'まだ'}</b><small>${ruby(t)}${v ? `　${v.name}` : ''}</small></div>`;
        })
        .join('')}</div>${
        fav.length
          ? `<h3>💗 よく 行った まち（${map === 'world' ? ruby('{世界|せかい}') : '日本'}）</h3><div class="recL">${fav.map(([t, v]) => `<div><i>📍</i><b>${nameWithKana(t)}</b><small>${v}回</small></div>`).join('')}</div>`
          : ''
      }${
        recentTrips().length
          ? `<h3>🖨️ ${ruby('{旅|たび}の しおり')}</h3><p class="sub">${ruby('さいきんの 5回。A4の 紙に {印刷|いんさつ} できるよ')}</p><div class="svL">${ruby(tripList())}</div><div class="row"><button class="btn sun" data-note>${ruby('📚 {自由研究|じゆうけんきゅう} ノートを 作る')}<small class="b">${ruby('しおりと 白{地図|ちず}を、ひょうし つきの 1さつに')}</small></button></div>`
          : ''
      }${
        r.log.length
          ? `<h3>📜 さいきんの たび</h3><div class="logL">${r.log.map((g) => `<div><small>${g.d}　${g.map === 'world' ? ruby('🌍 {世界|せかい}') : '🗾 日本'}${g.part ? '（ちほう）' : ''}・${g.years}年${g.coop ? `　🤝 ${g.ok ? 'めあて たっせい！' : 'あと 少し'}` : ''}</small><div>${g.rank.map((x, i) => `<span class="${x.h ? 'me' : ''}">${i + 1}${ruby('{位|い}')} ${CHARACTERS[x.c] ? faceImage(x.c) : ''}${money(x.w)}</span>`).join('')}</div></div>`).join('')}</div>`
          : ''
      }`
    );
  }
  // 本当に行った！：2びょうおすと金色に（もう一度でとりけし）
  function realPop(t) {
    const d = realVisitDate(map, t.id);
    pop(
      `<div class="tHead"><h2>${nameWithKana(t)}</h2><span class="ar">${ruby(areaName(A[t.area]))}</span></div>${d ? `<div class="goldN"><b>🌟 本当に 行った まち</b>　${d}</div>` : ''}<div class="fact"><span>${ruby(t.fact)}</span></div><div class="row">${ruby(holdButtonHTML(!!d))}</div>`,
    );
    onHold($('#panel .sheet:last-child [data-hold]'), () => {
      setRealVisit(map, t.id, !d);
      if (!d) SE.star();
      const md = checkMedals();
      const y = s.scrollTop;
      $('#panel').innerHTML = '';
      showZukan(go, { load, show, top }, map, tab).then(() => {
        const n = $('#screen .scr');
        if (n) n.scrollTop = y;
        if (!d) toast(`🌟 ${townName(t)}が 金色に なった！${md.length ? `<br>🏅 メダル「${md[0].name}」` : ''}`, 2200);
      });
    });
  }
  onSegment(s, (k, v) => showZukan(go, { load, show, top }, v, tab));
  const pop = (html, cls = '') => {
    const sh = sheet($('#panel'), `${html}<div class="row"><button class="btn" data-snd="back">とじる</button></div>`, {
      cls,
    });
    sh.veil.onclick = sh.close;
    sh.el.lastElementChild.firstElementChild.onclick = sh.close;
  };
  const hint = (t, icon, what) =>
    `<h2 class="ctr">${icon} ？？？</h2><p class="ctr">ヒント：${ruby(t.hint)}</p><p class="ctr sub">${ruby(what)}</p>`;
  s.addEventListener('click', (e) => {
    const zm = e.target.closest('[data-zm]');
    if (zm) {
      // その地方を大きく（もう一度おすとぜんぶ）
      const sv = $('.wMap svg', s);
      const on = zm.classList.contains('on');
      s.querySelectorAll('.wR .on').forEach((x) => x.classList.remove('on'));
      sv.dataset.full ||= sv.getAttribute('viewBox');
      let v = sv.dataset.full;
      if (!on) {
        zm.classList.add('on');
        const W = map === 'world';
        const k = W ? 1 : 0.81;
        const l = mapData.towns
          .filter((t) => A[t.area].region === zm.dataset.zm && isNearEurope(t))
          .map((t) => [(W && t.lon < -30 ? t.lon + 360 : t.lon) * k, -t.lat]);
        const X = l.map((q) => q[0]);
        const Y = l.map((q) => q[1]);
        const m = W ? 7 : 0.9;
        const x = Math.min(...X) - m;
        const y = Math.min(...Y) - m;
        v = [x, y, Math.max(...X) - x + m, Math.max(...Y) - y + m].map((q) => q.toFixed(2)).join(' ');
      }
      sv.setAttribute('viewBox', v);
      $('g', sv).setAttribute('stroke-width', +v.split(' ')[2] * 0.0016);
      return;
    }
    if (e.target.closest('[data-blank]')) return openBlankMap(mapData);
    if (e.target.closest('[data-note]')) return openNotebook(load);
    const tp = e.target.closest('[data-trip]');
    if (tp) {
      const t = recentTrips()[+tp.dataset.trip];
      return load(t.map).then((d) => openTripSheet(d, t));
    }
    const wy = e.target.closest('[data-wy]');
    if (wy) {
      const [ti, i] = wy.dataset.wy.split(':');
      const x = T[ti].shops[+i];
      return pop(
        `<h2 class="ctr">${x[0]} ${ruby(x[1])}</h2><p class="ctr sub">📍 ${nameWithKana(T[ti])}</p>${ruby(storyBody(storyOf(mapData, ti, x[1])))}`,
        'evs',
      );
    }
    const re = e.target.closest('[data-re]');
    if (re) return realPop(T[re.dataset.re]);
    const wa = e.target.closest('.wMap [data-a]');
    if (wa) {
      const a = A[wa.dataset.a];
      const v = been(a.id);
      s.querySelectorAll('.wMap .on').forEach((x) => x.classList.remove('on'));
      wa.classList.add('on');
      wa.parentNode.append(wa);
      $('.wI', s).innerHTML = v
        ? `<b>${nameWithKana(a)}</b>　${ruby(
            a.famous
              .slice(0, 3)
              .map((f) => `${f.icon} ${f.name}`)
              .join('・'),
          )}`
        : ruby(`<b>？？？</b>　ヒント：${a.famous[0].icon} ${a.famous[0].name}で {有名|ゆうめい}`);
      return;
    }
    if (e.target.closest('[data-go]')) return go('title');
    const b = e.target.closest(
      'button[data-tab], button[data-t], button[data-lm], button[data-fr], button[data-lo], button[data-fl]',
    );
    if (!b) return;
    const d = b.dataset;
    if (d.tab) return showZukan(go, { load, show, top }, map, d.tab);
    if (d.lm) {
      const m = mapData.landmarks.find((x) => x.town === d.lm);
      const t = T[d.lm];
      return pop(
        z.marks[key(d.lm)]
          ? landmarkCard(m, t, A[t.area])
          : hint(t, '📸', 'この まちに 止まると、{写真|しゃしん}が とれるよ'),
        'lm',
      );
    }
    if (d.fr) {
      const f = mapData.friends.find((x) => x.town === d.fr);
      const t = T[d.fr];
      return pop(
        z.friends[key(d.fr)]
          ? `<div class="evC">${ruby(friendBody(f, t))}</div>`
          : `<h2 class="ctr">${f.icon} ？？？</h2><p class="ctr">${ruby(`<b>${townName(t)}</b>の お店を ぜんぶ 買うと 会えるよ`)}</p>`,
        'evs',
      );
    }
    if (d.lo) {
      const v = mapData.events.find((x) => x.area === d.lo);
      const a = A[d.lo];
      return pop(
        z.locals[key(d.lo)]
          ? `<div class="evC">${ruby(localBody(v, a))}</div>`
          : `<h2 class="ctr">${v.icon} ？？？</h2><p class="ctr">${ruby(`<b>${areaName(a)}</b>の まちに 止まると 出会えるかも`)}</p>`,
        'evs',
      );
    }
    if (d.fl) {
      const a = A[d.fl];
      if (b.classList.contains('no')) return pop(`<p class="ctr">${ruby('この 国に 行くと、名前が わかるよ')}</p>`);
      return pop(
        `<div class="ctr"><img class="flagImg" src="${new URL(`../../img/flags/${a.iso2}.svg`, import.meta.url).href}" alt=""><h2>${nameWithKana(a)}</h2><p>${ruby(`{首都|しゅと}：${withKana(a.capital, a.capitalKana)}`)}</p>${a.hello ? `<p>👋 ${a.hello.lang}の あいさつ「<b>${a.hello.text}</b>」</p>` : ''}</div>`,
      );
    }
    const t = T[d.t];
    const a = A[t.area];
    const v = z.towns[key(d.t)];
    pop(
      v
        ? `<div class="tHead"><h2>${nameWithKana(t)}</h2><span class="ar">${ruby(areaName(a))}</span><div class="mo"><small>行った 回数</small>${v}回</div></div>${realVisitDate(map, t.id) ? `<div class="goldN"><b>🌟 本当に 行った まち</b>　${realVisitDate(map, t.id)}</div>` : ''}<div class="fact"><span>${ruby(t.fact)}${t.fest ? `<br>🏮 ${t.fest.m}月は「${ruby(t.fest.name)}」` : ''}</span></div>${a.hello ? `<p class="ctr">👋 ${a.hello.lang}の あいさつ「<b>${a.hello.text}</b>」</p>` : ''}<div class="bagL">${t.shops.map((x) => `<span>${x[0]} ${ruby(x[1])}</span>`).join('')}</div><div class="whyL">${t.shops.map((x, i) => (z.whys[key(`${t.id}:${i}`)] && storyOf(mapData, t.id, x[1]) ? ruby(storyBody({ ...storyOf(mapData, t.id, x[1]), text: `<b>${x[0]} ${x[1]}</b>${storyOf(mapData, t.id, x[1]).text}` })) : '')).join('')}</div><p class="sub">${ruby(`${areaName(a)}の {名物|めいぶつ}：`)}${a.famous.map((f) => `${f.icon}${ruby(f.name)}${f.top ? ruby(`（${map === 'world' ? '{世界|せかい}' : '日本'}一）`) : ''}`).join('・')}</p>`
        : hint(t, '', 'ゲームで 行くと、ここに のるよ'),
    );
  });
}
export { htmlToElement, CONFIG };
