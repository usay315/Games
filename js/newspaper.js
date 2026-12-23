// ミラクル新聞（docs/gacha-events.md の 5）：その しあいで いちばん すごかった 点の 写真と 見出しの 新聞
// ・写真：自分が 点を 取った あとの 得点の カメラ（カットイン）の 1コマ。すごい 点が 出た ときだけ 撮りなおす（1試合 CONFIG.news.shots まいまで）
//   画面の 絵（WebGL の canvas）は、描いた すぐ あと（同じ フレーム）に うつす。あとから だと 消えて いる
// ・新聞：ひらいた ときだけ canvas に 描く（1200×900）。けっかの 画面と ずかんの「きろく」から ひらく
// ・新しい CONFIG.news.keep まいを この 端末に 保存（localStorage。写真は JPEG）。子どもの 名前は 入れない（キャラの 名前だけ）
import { CONFIG } from './config.js';

const KEY = 'tennis.news';
const N = CONFIG.news;
const PAPER = { w: 1200, h: 900 };

// 点の すごさ：p = { combo, special, miracle, dive, match, rally }（combo・special は 名前）
//   kind：見出しの 種類。rank：くらべる 数（同じ 種類なら ラリーが 長い ほう）
function newsScore(p) {
  const S = N.score;
  const long = p.rally >= N.minRally;
  const kind = p.combo
    ? 'combo'
    : p.special
      ? 'special'
      : p.miracle
        ? 'miracle'
        : long
          ? 'rally'
          : p.dive
            ? 'dive'
            : p.match
              ? 'match'
              : 'plain';
  return { kind, rank: S[kind] + (kind === 'rally' || kind === 'special' ? Math.min(p.rally, 40) * 0.5 : 0) };
}

// 1試合の 写真係
export function createReporter() {
  let best = null;
  let want = null;
  let shots = 0;
  return {
    // 試合の はじめ
    start() {
      best = null;
      want = null;
      shots = 0;
    },
    // 自分が 点を 取った：撮る なら 予約して true。ふつうの 点は、まだ 1まいも ない ときだけ
    point(p) {
      const s = newsScore(p);
      want = null;
      if (shots >= N.shots || (best && s.rank <= best.rank) || (best && s.kind === 'plain')) return false;
      want = { ...p, ...s };
      return true;
    },
    get want() {
      return want;
    },
    // 描いた すぐ あとに よぶ（cv：画面の canvas）
    snap(cv) {
      if (!want) return false;
      try {
        best = { ...want, ...grabPhoto(cv) };
        shots++;
      } catch (e) {
        console.warn('新聞の 写真:', e);
      }
      want = null;
      return true;
    },
    drop() {
      want = null;
    },
    get best() {
      return best;
    },
    get shots() {
      return shots;
    },
  };
}

// 画面の まん中を 切りとって 小さく（横長は 16:9。たて長は 2:3 で 下より：足まで 入れる）
function grabPhoto(cv) {
  const P = N.photo;
  const W = cv.width;
  const H = cv.height;
  const tall = H > W;
  const ar = tall ? 2 / 3 : 16 / 9;
  let cw = W;
  let ch = W / ar;
  if (ch > H) {
    ch = H;
    cw = H * ar;
  }
  const sx = (W - cw) / 2;
  const sy = (H - ch) * (tall ? P.portraitBias : 0.5);
  const ow = tall ? Math.round(P.long * ar) : P.long;
  const oh = tall ? P.long : Math.round(P.long / ar);
  const c = document.createElement('canvas');
  c.width = ow;
  c.height = oh;
  c.getContext('2d').drawImage(cv, sx, sy, cw, ch, 0, 0, ow, oh);
  return { photo: c.toDataURL('image/jpeg', P.q), pw: ow, ph: oh };
}

// 見出し（M：自分の キャラ・C：あいて・sp：ひっさつ・combo：合体ワザ）
export function headline(e) {
  const M = e.meName;
  const C = e.cpuName;
  switch (e.kind) {
    case 'combo':
      return `${M}、合体ワザ「${e.combo}」で 決めた！！`;
    case 'special':
      return e.rally >= N.minRally
        ? `${M}、${e.rally}ラリーの 大げきせんを ${e.special}で せいす！！`
        : `${M}の ひっさつ「${e.special}」が ズバッと 決まる！！`;
    case 'miracle':
      return `${M}、${C}の ひっさつを ミラクル カウンター！！`;
    case 'rally':
      return `${M}、${e.rally}ラリーの 大げきせんを せいす！！`;
    case 'dive':
      return `${M}、とびこんで ナイス リターン！！`;
    case 'match':
      return `${M}、さいごの 1点を 決めて しょうり！！`;
    default:
      return e.won ? `${M}、${C}に 勝った！！` : `${M}、${C}と 大せっせん！`;
  }
}

// 保存（新しい じゅん）。いっぱいで 入らない ときは 古い ものから へらす
export function loadNews() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(a) ? a.filter((e) => e && e.photo) : [];
  } catch {
    return [];
  }
}
export function saveNews(entry) {
  const list = [entry, ...loadNews()].slice(0, N.keep);
  for (let n = list.length; n >= 1; n--) {
    try {
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, n)));
      return list.slice(0, n);
    } catch {
      /* 入らない：1まい へらす */
    }
  }
  return [entry];
}
export const nextIssue = () => (loadNews()[0]?.no || 0) + 1;

// ---------- 新聞を 描く ----------
const FONT = {
  head: "GHead, 'Dela Gothic One', 'Hiragino Maru Gothic ProN', sans-serif",
  body: "GBody, 'Hiragino Maru Gothic ProN', 'Hiragino Sans', sans-serif",
};
const INK = '#1d1a16';
const RED = '#c8202a';
const WEEK = '日月火水木金土';
export const paperDate = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`;
};

const loadImg = (src) =>
  new Promise((ok) => {
    if (!src) return ok(null);
    if (typeof src !== 'string') return ok(src); // canvas（ロボマルの 顔）
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = src;
  });
// 文字を 幅で 折る（ことばの あいだの 空白で。長い ことばは 1字ずつ）
function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ').map((w, i, a) => (i < a.length - 1 ? `${w} ` : w))) {
      // 古い Safari は 正規表現の 後読みが ない
      if (ctx.measureText(line + word).width <= maxW) {
        line += word;
        continue;
      }
      if (line) {
        lines.push(line.trimEnd());
        line = '';
      }
      for (const ch of word) {
        if (ctx.measureText(line + ch).width > maxW && line) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
  }
  return lines;
}
// 大きい 字から 小さく して、maxLines 行に 入る 大きさ
function fit(ctx, text, maxW, maxLines, big, small, font, weight = '') {
  for (let s = big; s >= small; s -= 2) {
    ctx.font = `${weight} ${s}px ${font}`;
    const lines = wrap(ctx, text, maxW);
    if (lines.length <= maxLines) return { size: s, lines };
  }
  ctx.font = `${weight} ${small}px ${font}`;
  return { size: small, lines: wrap(ctx, text, maxW).slice(0, maxLines) };
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function face(ctx, img, x, y, r, ring = INK) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  if (img) {
    ctx.clip();
    ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = ring;
  ctx.stroke();
}

// e：保存した 1まい（reporter：記者＝その ときの ふきだしの 人）。art：{ robo（記者の 顔。canvas か data:）, me, cpu（顔の data:）}
export async function drawNewspaper(cv, e, art = {}) {
  const sample = `${e.head}${e.praise}${e.sub}${e.place}${e.reporter || ''}フィーバー！ラリー しんぶん第号年月日写真ロボマル記者0123456789`;
  try {
    await Promise.all([
      document.fonts.load(`40px ${FONT.head}`, sample),
      document.fonts.load(`800 30px ${FONT.body}`, sample),
      document.fonts.load(`500 30px ${FONT.body}`, sample),
    ]);
  } catch {
    /* ふつうの 字で 描く */
  }
  const [photo, robo, meF, cpuF] = await Promise.all([
    loadImg(e.photo),
    loadImg(art.robo),
    loadImg(art.me),
    loadImg(art.cpu),
  ]);
  const { w: W, h: H } = PAPER;
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  // 紙・ふち
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.85);
  g.addColorStop(0, '#fbf6e8');
  g.addColorStop(1, '#eadfc4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, W - 44, H - 44);
  // 題字・号と 日付（題字の 下の 行）
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  fit(ctx, 'フィーバー！ラリー しんぶん', W - 100, 1, 74, 50, FONT.head);
  ctx.fillText('フィーバー！ラリー しんぶん', W / 2, 98);
  ctx.fillRect(40, 118, W - 80, 7);
  ctx.font = `800 25px ${FONT.body}`;
  ctx.textAlign = 'left';
  ctx.fillText(`第${e.no || 1}号`, 48, 153);
  ctx.textAlign = 'right';
  ctx.fillText(paperDate(e.t), W - 48, 153);
  ctx.fillRect(40, 166, W - 80, 2);
  // 見出し（赤・2行まで）
  const hd = fit(ctx, e.head, W - 110, 2, 72, 44, FONT.head);
  ctx.textAlign = 'center';
  hd.lines.forEach((l, i) => {
    const y = 166 + hd.size * 1.12 * (i + 1);
    ctx.lineWidth = Math.max(6, hd.size * 0.12);
    ctx.strokeStyle = '#fff';
    ctx.lineJoin = 'round';
    ctx.strokeText(l, W / 2, y);
    ctx.fillStyle = RED;
    ctx.fillText(l, W / 2, y);
  });
  const top = 166 + hd.size * 1.12 * hd.lines.length + 24;
  // 小見出し：しあいの ようす
  ctx.font = `800 30px ${FONT.body}`;
  ctx.fillStyle = INK;
  ctx.fillText(fit(ctx, e.sub, W - 120, 1, 30, 20, FONT.body, 800).lines[0] || '', W / 2, top + 8);
  ctx.fillRect(60, top + 26, W - 120, 2);
  // 写真（左。白い わく・少し ななめ）
  const y0 = top + 46;
  const boxW = 640;
  const boxH = H - 70 - y0;
  const tall = e.ph > e.pw;
  const s = Math.min((boxW - 40) / e.pw, (boxH - 64) / e.ph);
  const pw = e.pw * s;
  const ph = e.ph * s;
  const cx = 44 + boxW / 2;
  const cy = y0 + (boxH - 34) / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tall ? -0.035 : -0.025);
  ctx.shadowColor = 'rgba(0,0,0,.35)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#fff';
  ctx.fillRect(-pw / 2 - 14, -ph / 2 - 14, pw + 28, ph + 28);
  ctx.shadowColor = 'transparent';
  if (photo) ctx.drawImage(photo, -pw / 2, -ph / 2, pw, ph);
  else {
    ctx.fillStyle = '#9fb4c9';
    ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
  ctx.restore();
  ctx.font = `800 22px ${FONT.body}`;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(`写真：${e.reporter || 'ロボマル'}記者`, cx, Math.min(H - 52, cy + ph / 2 + 50));
  // 右の らん：ロボマルの ひとこと
  const rx = 44 + boxW + 30;
  const rw = W - 50 - rx;
  ctx.fillRect(rx - 16, y0, 2, H - 60 - y0);
  face(ctx, robo, rx + 48, y0 + 52, 44);
  ctx.textAlign = 'left';
  ctx.font = `26px ${FONT.head}`;
  ctx.fillStyle = INK;
  ctx.fillText(`${e.reporter || 'ロボマル'}記者の`, rx + 104, y0 + 44);
  ctx.fillText('ひとこと', rx + 104, y0 + 78);
  const pr = fit(ctx, e.praise, rw - 44, 4, 30, 22, FONT.body, 800);
  const bh = pr.lines.length * pr.size * 1.32 + 34;
  const by = y0 + 112;
  roundRect(ctx, rx, by, rw, bh, 22);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rx + 34, by + 2);
  ctx.lineTo(rx + 48, by - 18);
  ctx.lineTo(rx + 62, by + 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(rx + 36, by + 2, 24, 5);
  ctx.fillStyle = INK;
  pr.lines.forEach((l, i) => ctx.fillText(l, rx + 22, by + 17 + pr.size * (1.05 + 1.32 * i)));
  // 右の らん：しあいの けっか（2人の 顔・場所）
  const ky = Math.max(by + bh + 34, H - 270);
  ctx.font = `26px ${FONT.head}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = e.won ? RED : INK;
  ctx.fillText(e.won ? 'しょうり！' : 'おしかった！', rx + rw / 2, ky + 4);
  const fy = ky + 82;
  face(ctx, meF, rx + rw * 0.22, fy, 46, '#ff8a1f');
  face(ctx, cpuF, rx + rw * 0.78, fy, 46, '#7b61d9');
  ctx.font = `30px ${FONT.head}`;
  ctx.fillStyle = INK;
  ctx.fillText('VS', rx + rw / 2, fy + 11);
  ctx.font = `800 24px ${FONT.body}`;
  ctx.fillText(e.meName, rx + rw * 0.22, fy + 82);
  ctx.fillText(e.cpuName, rx + rw * 0.78, fy + 82);
  ctx.font = `800 22px ${FONT.body}`;
  ctx.fillStyle = '#5a5246';
  ctx.fillText(
    fit(ctx, e.place, rw, 1, 22, 16, FONT.body, 800).lines[0] || '',
    rx + rw / 2,
    Math.min(H - 52, fy + 122),
  );
  return cv;
}

// 新聞の 絵（JPEG）。ひらいた ときに 先に 作っておく（iPad は ボタンを 押した すぐ あとで ないと 共有の 画面が 出ない）
export const paperBlob = (cv) => new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.92));
// しゃしんに ほぞん：iPad などは 共有の 画面（「画像を 保存」）。できない ときは ダウンロード
export function savePaper(blob, name) {
  if (!blob) return 'none';
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).catch(() => {
      /* やめた */
    });
    return 'share';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'download';
}
