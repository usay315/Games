// KTX2（GPU がそのまま使える、縮めた絵）を作る・調べる
// ・JPG や WebP は、GPU に載せるときに広げられて 1画素 4バイトになる。KTX2（Basis ETC1S）は 1画素 0.5〜1バイトのまま載る
// ・ブラウザでは three.js の KTX2Loader が、その端末の形式（iPad は ETC2 / ASTC、PC は BC7 など）に変えてから GPU に渡す
// ・エンコーダは npm の ktx2-encoder（Basis Universal の wasm。MIT / Apache-2.0）
import { encodeToKTX2 } from 'ktx2-encoder';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import sharp from 'sharp';

// エンコーダは途中のようすを console.log に たくさん書くので、変換の間だけ だまらせる
// （wasm は 一度目の読みこみのときの console.log を覚えるので、その時に 切りかえられる関数を わたす）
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

// 絵（JPG・PNG・WebP のバイト列）→ KTX2 のバイト列
// color：色の絵（sRGB）か。normal：凹凸の絵（normal map）か。flipY：上下を返す（KTX2 は読むときに返せないので、作るときに返す）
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

// KTX2 の設定：マニフェストの いちばん上の ktx2（全部の モデルと 空）に、決まりの 種類ごとの ktx2.contracts[contract]、
// 素材ごとの optimize.ktx2（空は ktx2）を 順に 重ねる。false で その素材だけ やめる
// （_ で はじまる 説明の 欄は 落とす。変換の 設定が 変わったときだけ 作りなおしに なるように）
const plain = (o) =>
  Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('_') && k !== 'contracts'));
export function ktx2Options(m, own, contract) {
  if (own === false || (!m.ktx2 && !own)) return undefined;
  const byContract = (contract && m.ktx2?.contracts?.[contract]) || {};
  return { ...plain(m.ktx2), ...plain(byContract), ...plain(typeof own === 'object' ? own : {}) };
}

// 質感（kind: pbr）の どの 絵を KTX2 に するか（VS-1d）：source.maps から ktx2.skip を のぞいた もの
// ・skip：ゲームが 読んだ あとに 画素を ぬりかえる 絵（芝生・砂の 色の 絵は js/scene.js の gradientMap）は JPG の まま
// ・ゲーム（js/assets.js の pbrKTX2Maps）も 同じ 決まりで 読む ファイルを 決める
export function pbrKTX2Maps(m, a) {
  const k = a?.kind === 'pbr' && ktx2Options(m, a.ktx2);
  if (!k) return [];
  const skip = new Set(k.skip || []);
  return (a.source?.maps || []).filter((x) => !skip.has(x));
}

// KTX2 の頭（ヘッダ）から、たて・よこ・段（mipmap の数）を読む
export function ktx2Info(buf) {
  const b = Buffer.from(buf);
  if (b.length < 48 || b.toString('latin1', 1, 7) !== 'KTX 20') return null;
  return { w: b.readUInt32LE(20), h: b.readUInt32LE(24), levels: Math.max(1, b.readUInt32LE(40)) };
}

// glTF の中の絵を KTX2 に（glTF-Transform の doc に直接）
// slots：どの使われ方の絵を変えるか（材質の baseColorTexture・normalTexture など。正規表現の文字）
// ・ゲームのキャラは MeshLambertMaterial（色と凹凸の絵だけ）なので、粗さと金属の絵は WebP のまま残す（GPU には載らない）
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
