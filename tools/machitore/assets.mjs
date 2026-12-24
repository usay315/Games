// まちトレ！のフォントと絵を作り、machitore/fonts と machitore/img に書き出す
//
// 使い方：node tools/machitore/assets.mjs [fonts] [faces] [landmarks] [flags] [icons]
//   何も書かなければ全部を作る。flags を作る前に、tools/machitore で npm ci をしておく
//     fonts      ゲームで使う文字だけに絞ったフォント。画面の文やまちの名前を変えたら作りなおす
//     faces      3Dモデルから撮るキャラの顔
//     landmarks  ランドマークの3Dから撮る写真。js/scene/landmarks.js の形を変えたら作りなおす
//     flags      国旗の SVG（flag-icons、MIT）。地図にある国の分だけ
//     icons      ホーム画面に置くときのアイコン
import path from 'node:path';
import fsp from 'node:fs/promises';
import { abs, addCredit, fmtBytes, loadManifest, log } from '../pipeline/lib/util.mjs';
import { buildFont } from '../pipeline/lib/fonts.mjs';
import { openPage, withBrowser } from './lib/browser.mjs';
import { GAME, scriptFiles } from './lib/files.mjs';
import { MAPS } from './lib/maps.mjs';

const IMAGE_DIR = path.join(GAME, 'img');
const FLAG_ICONS_VERSION = '7.9.0'; // package.json の版とそろえる
const FONT_MAX_BYTES = 420000;
const ICON_SIZES = [180, 192, 512];

// ---------- フォント ----------
// out はファイル名、asset は元のフォント（assets/pipeline.json の id）、extra は文から組み立てて出す文字
function fontRecipes() {
  const scripts = scriptFiles('js');
  const data = scriptFiles('data');
  const inFolder = (folder) => scripts.filter((file) => file.startsWith(folder));
  const allTexts = ['index.html', ...scripts, ...data];
  const headingTexts = ['js/config.js', ...inFolder('js/play/'), ...inFolder('js/ui/'), ...data];
  return [
    { out: 'display', asset: 'font.display', from: headingTexts, extra: '0123456789＋−×％' },
    { out: 'head', asset: 'font.head', from: allTexts, extra: '①②③④' },
    { out: 'body', asset: 'font.body', from: allTexts, extra: '①②③④' },
  ];
}

async function makeFonts() {
  const manifest = await loadManifest();
  for (const { out, asset, from, extra } of fontRecipes()) {
    const { source, raw } = manifest.assets.find(({ id }) => id === asset);
    const recipe = {
      id: `machitore.${asset}`,
      source,
      raw,
      out: `machitore/fonts/${out}.woff2`,
      chars: { from: from.map((file) => `machitore/${file}`), extra },
      maxBytes: FONT_MAX_BYTES,
    };
    await buildFont(manifest, recipe, { force: true });
  }
}

// ---------- 3Dから撮る絵 ----------
const saveDataUrl = async (name, dataUrl) => {
  const image = Buffer.from(dataUrl.split(',')[1], 'base64');
  await fsp.writeFile(path.join(IMAGE_DIR, name), image);
  return image.length;
};

// 撮影用のページを開き、ページの中の関数 window[shootName]() の結果を返す
async function shootPage(pageName, shootName) {
  return withBrowser(async ({ browser, url }) => {
    const page = await openPage(browser, { viewport: { width: 512, height: 512 } });
    page.on('pageerror', (error) => log.warn(error.message));
    await page.goto(`${url}/tools/machitore/${pageName}`);
    await page.waitForFunction('window.ready');
    return page.evaluate((name) => window[name](), shootName);
  });
}

async function makeFaces() {
  const faces = Object.entries(await shootPage('faces.html', 'faces'));
  for (const [characterId, dataUrl] of faces) await saveDataUrl(`face_${characterId}.webp`, dataUrl);
  log.ok(`キャラの顔 ${faces.length}枚`);
}

async function makeLandmarks() {
  const photos = Object.entries(await shootPage('landmarks.html', 'shoot'));
  let bytes = 0;
  for (const [townId, photo] of photos) bytes += await saveDataUrl(`lm_${townId}.webp`, photo.url);
  log.ok(`ランドマークの写真 ${photos.length}枚、合計 ${fmtBytes(bytes)}`);
  log.info(`  三角形の数：${photos.map(([townId, photo]) => `${townId} ${photo.tris}`).join('、')}`);
}

// ---------- 国旗 ----------
async function makeFlags() {
  const countryCodes = MAPS.world.areas.map((area) => area.iso2).filter(Boolean);
  const sourceDir = abs('tools/machitore/node_modules/flag-icons/flags/4x3');
  const flagDir = path.join(IMAGE_DIR, 'flags');
  await fsp.rm(flagDir, { recursive: true, force: true });
  await fsp.mkdir(flagDir, { recursive: true });
  let bytes = 0;
  for (const code of countryCodes) {
    const file = path.join(flagDir, `${code}.svg`);
    await fsp.copyFile(path.join(sourceDir, `${code}.svg`), file);
    bytes += (await fsp.stat(file)).size;
  }
  await addCredit({
    file: 'machitore/img/flags/',
    source: `flag-icons ${FLAG_ICONS_VERSION}`,
    url: 'https://github.com/lipis/flag-icons',
    author: 'Panayiotis Lipiridis',
    license: 'MIT',
    note: `国旗 ${countryCodes.length}まい（SVG・そのまま）`,
  });
  log.ok(`国旗 ${countryCodes.length}枚、合計 ${fmtBytes(bytes)}`);
}

// ---------- アイコン ----------
// 線路を走る青と赤の汽車
function iconSVG() {
  const sleepers = [40, 120, 200, 280, 360, 440, 510].map((x) => `<path d="M${x} 416v68"/>`).join('');
  const wheels = [146, 256, 360].map((x) => `<circle cx="${x}" cy="382" r="42" fill="#fff"/>`).join('');
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">',
    // 空、太陽、丘、線路
    '<rect width="512" height="512" fill="#7fd6ff"/>',
    '<circle cx="400" cy="112" r="52" fill="#ffd23f"/>',
    '<path d="M0 330Q130 250 270 318T512 296V512H0Z" fill="#7fcf72"/>',
    '<path d="M0 430H512" stroke="#14213a" stroke-width="20"/>',
    '<path d="M0 468H512" stroke="#14213a" stroke-width="20"/>',
    `<g stroke="#a9794c" stroke-width="22">${sleepers}</g>`,
    // 汽車
    '<g stroke="#14213a" stroke-width="16" stroke-linejoin="round">',
    '<path d="M120 250v-66h58v66" fill="#ffd23f"/>',
    '<rect x="82" y="244" width="220" height="130" rx="26" fill="#2f8cff"/>',
    '<rect x="262" y="150" width="150" height="224" rx="26" fill="#ff4d5a"/>',
    '<rect x="292" y="184" width="90" height="74" rx="12" fill="#e9f8ff"/>',
    '<path d="M82 330H40v44H82Z" fill="#fff"/>',
    `${wheels}</g>`,
    // 煙
    '<g fill="#fff"><circle cx="150" cy="140" r="26"/><circle cx="110" cy="104" r="34"/><circle cx="62" cy="72" r="26"/></g>',
    '</svg>',
  ].join('');
}

async function makeIcons() {
  const svg = iconSVG();
  await fsp.writeFile(path.join(IMAGE_DIR, 'icon.svg'), svg);
  await withBrowser(async ({ browser }) => {
    const page = await openPage(browser);
    for (const size of ICON_SIZES) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
      await page.screenshot({ path: path.join(IMAGE_DIR, `icon-${size}.png`) });
    }
  });
  log.ok(`アイコン ${ICON_SIZES.length}枚`);
}

const MAKERS = { fonts: makeFonts, faces: makeFaces, landmarks: makeLandmarks, flags: makeFlags, icons: makeIcons };
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(MAKERS);
for (const name of names) {
  if (!Object.hasOwn(MAKERS, name)) throw new Error(`作れるのは ${Object.keys(MAKERS).join('・')}：${name}`);
}
for (const name of names) await MAKERS[name]();
