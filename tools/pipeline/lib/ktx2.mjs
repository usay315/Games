// KTX2（GPU に圧縮したまま載る絵）を作る・調べる
// JPG や WebP は、GPU に載せると1画素4バイトに広がる。KTX2（Basis ETC1S）は1画素 0.5〜1バイトのまま載る。
// ブラウザでは three.js の KTX2Loader が、端末に合う形式（iPad は ETC2 か ASTC、PC は BC7 など）に変える。
// エンコーダは npm の ktx2-encoder（Basis Universal の wasm、MIT / Apache-2.0）
import { encodeToKTX2 } from 'ktx2-encoder';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import sharp from 'sharp';

// エンコーダは途中経過を console.log に大量に書くので、変換の間だけ出力を止める。
// wasm は最初に読みこんだときの console.log を覚えるので、そのときに、出力を切りかえられる関数を渡しておく
let muted = false;
let ready = false;
async function quietly(fn) {
  const orig = console.log;
  if (!ready) {
    console.log = (...a) => {
      if (!muted) orig(...a);
    };
  }
  muted = true;
  try {
    return await fn();
  } finally {
    muted = false;
    if (!ready) {
      console.log = orig;
      ready = true;
    }
  }
}

const decode = async (buf) => {
  const { data, info } = await sharp(Buffer.from(buf)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data) };
};

// 絵（JPG・PNG・WebP のバイト列）を KTX2 に変える
//   color   色のテクスチャ（sRGB）か
//   normal  法線マップか
//   flipY   上下を反転する。KTX2 は読むときに反転できないので、作るときにする
export async function encodeImage(
  buf,
  { color = true, normal = false, quality = 128, flipY = false, mipmap = true } = {},
) {
  return quietly(() =>
    encodeToKTX2(new Uint8Array(buf), {
      isUASTC: false,
      qualityLevel: quality,
      compressionLevel: 2,
      isKTX2File: true,
      generateMipmap: mipmap,
      isPerceptual: color,
      isSetKTX2SRGBTransferFunc: color,
      isNormalMap: !color && normal,
      isYFlip: flipY,
      imageDecoder: decode,
    }),
  );
}

// 素材に使う KTX2 の設定。マニフェスト全体の ktx2、種類ごとの ktx2.contracts、素材ごとの設定の順に重ねる。
// 素材の設定が false なら KTX2 にしない。
// 名前が _ で始まる説明の欄は外す。説明の書きかえだけで、変換をやりなおさないようにするため
const plain = (o) =>
  Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('_') && k !== 'contracts'));
export function ktx2Options(m, own, contract) {
  if (own === false || (!m.ktx2 && !own)) return undefined;
  const byContract = (contract && m.ktx2?.contracts?.[contract]) || {};
  return { ...plain(m.ktx2), ...plain(byContract), ...plain(typeof own === 'object' ? own : {}) };
}

// 質感の素材（kind: pbr）のうち、KTX2 にする絵
// ktx2.skip には、ゲームが読んだあとに画素を塗りかえる絵（js/scene.js の gradientMap を使う芝生や砂の色）を書き、JPG のままにする。
// ゲーム側の js/assets.js の pbrKTX2Maps と決まりをそろえる
export function pbrKTX2Maps(m, a) {
  const k = a?.kind === 'pbr' && ktx2Options(m, a.ktx2);
  if (!k) return [];
  const skip = new Set(k.skip || []);
  return (a.source?.maps || []).filter((x) => !skip.has(x));
}

// KTX2 のヘッダーから、幅・高さ・mipmap の段数を読む
export function ktx2Info(buf) {
  const b = Buffer.from(buf);
  if (b.length < 48 || b.toString('latin1', 1, 7) !== 'KTX 20') return null;
  return { w: b.readUInt32LE(20), h: b.readUInt32LE(24), levels: Math.max(1, b.readUInt32LE(40)) };
}

// glTF の中のテクスチャを KTX2 に変える。slots は、変える絵の使われ方（baseColorTexture など）を表す正規表現
// ゲームのキャラの材質は色と法線のテクスチャしか使わない。粗さと金属のテクスチャは GPU に載らないので、WebP のまま残す
export async function ktx2Doc(doc, { quality = 128, slots = 'baseColorTexture|normalTexture' } = {}) {
  const re = new RegExp(`^(${slots})$`);
  const graph = doc.getGraph();
  const root = doc.getRoot();
  let n = 0;
  let before = 0;
  let after = 0;
  for (const t of root.listTextures()) {
    if (t.getMimeType() === 'image/ktx2') continue;
    const used = graph
      .listParentEdges(t)
      .filter((e) => e.getParent() !== root)
      .map((e) => e.getName());
    if (!used.some((s) => re.test(s))) continue;
    const color = used.some((s) => /baseColor|emissive/.test(s));
    const img = t.getImage();
    const k = await encodeImage(img, { color, normal: !color && used.includes('normalTexture'), quality });
    before += img.byteLength;
    after += k.byteLength;
    n++;
    t.setImage(k).setMimeType('image/ktx2');
    const uri = t.getURI();
    if (uri) t.setURI(uri.replace(/\.\w+$/, '.ktx2'));
  }
  if (n) doc.createExtension(KHRTextureBasisu).setRequired(true);
  return { n, before, after };
}
