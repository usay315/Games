// お試しページを組み立てる：machitore/ と、使うキャラ・音だけを 1つのフォルダにまとめる（公開中のゲームにはさわらない）
// 使い方：node tools/machitore/pack.mjs [--out フォルダ]（ふつうは assets/_report/machitore/pack。コミットしない）
// 外への通信がとめられる場所でも動くように、モデルは解凍プログラムのいらない形にする。three.js は cdn.jsdelivr.net から読む
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const G = path.join(ROOT, 'machitore');
const i = process.argv.indexOf('--out');
const OUT = i > 0 ? path.resolve(process.argv[i + 1]) : path.join(ROOT, 'assets/_report/machitore/pack');
const mark = path.join(OUT, '.pack'); // この道具が作ったフォルダだけ消して作りなおす
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length) {
  if (!fs.existsSync(mark)) throw new Error(`${OUT} に べつの ファイルが あるので 止めました`);
  fs.rmSync(OUT, { recursive: true });
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(mark, '');
const read = (p) => fs.readFileSync(p, 'utf8');
const put = (p, b) => {
  fs.mkdirSync(path.dirname(path.join(OUT, p)), { recursive: true });
  fs.writeFileSync(path.join(OUT, p), b);
};
const swap = (s, a, b) => {
  if (!s.includes(a)) throw new Error(`見つからない：${a}`);
  return s.replaceAll(a, b);
};

for (const d of ['css', 'js', 'data', 'fonts', 'img']) {
  fs.cpSync(path.join(G, d), path.join(OUT, d), { recursive: true, filter: (p) => !p.endsWith('.md') });
}
let html = read(path.join(G, 'index.html'))
  .replace(/\?v=[\w.-]+/g, '')
  .replace(/^.*rel="manifest".*\n/m, '');
html = swap(
  html,
  '</title>',
  '</title>\n<meta name="claude:search" content="まちトレ！は、日本や世界を汽車でめぐり、名物のお店を買ってまちを育てる3Dのすごろくゲーム。さいころをふり、目的地をめざし、地理や算数のクイズに答える。1〜4人、小学生と家族むけ。A 3D travel board game about Japan and the world for kids.">',
);
put('index.html', html);

// 音：使う分だけ
const snd = read(path.join(G, 'js/sound/sound.js'));
const names = (re) => [...snd.match(re)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const man = JSON.parse(read(path.join(ROOT, 'assets/audio/manifest.json')));
const use = {};
for (const k of names(/KEYS = \[([^\]]*)\]/)) if (man[k]) use[k] = [].concat(man[k]).slice(0, 2);
for (const f of new Set([...Object.values(use).flat(), ...names(/BGM = \{([^}]*)\}/)])) {
  const s = path.join(ROOT, 'assets/audio', f);
  if (fs.existsSync(s)) put(`assets/audio/${f}`, fs.readFileSync(s));
  else console.warn('音が ない', f);
}
put('assets/audio/manifest.json', JSON.stringify(use));
put('js/sound/sound.js', swap(snd, '../../../assets/audio/', '../../assets/audio/'));
const MODELS = 'js/scene/character-models.js';
let models = swap(read(path.join(G, MODELS)), '../../../assets/models/chars/', '../../assets/models/chars/');
models = swap(
  models,
  'loader.register(({ json }) => {',
  'loader.register((parser) => { const { json } = parser; parser.textureLoader = new THREE.TextureLoader(parser.options.manager);',
);
put(MODELS, models);

// モデル：Draco をほどき、色の絵だけのこす
const r = createRequire(path.join(ROOT, 'tools/pipeline/package.json'));
const { NodeIO, Logger, Verbosity } = r('@gltf-transform/core');
const { ALL_EXTENSIONS } = r('@gltf-transform/extensions');
const { prune, quantize } = r('@gltf-transform/functions');
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'draco3d.decoder': await r('draco3dgltf').createDecoderModule() });
const { CHARACTERS } = await import(path.join(G, 'js/characters.js'));
for (const f of new Set(Object.values(CHARACTERS).map((c) => c.file))) {
  const d = await io.read(path.join(ROOT, `assets/models/chars/${f}.glb`));
  d.setLogger(new Logger(Verbosity.ERROR));
  for (const m of d.getRoot().listMaterials()) {
    m.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
  }
  for (const e of d.getRoot().listExtensionsUsed()) if (/draco|basisu/.test(e.extensionName)) e.dispose();
  await d.transform(prune(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }));
  put(`assets/models/chars/${f}.glb`, await io.writeBinary(d));
}
fs.rmSync(mark);
let n = 0;
let z = 0;
const list = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else {
      n++;
      z += fs.statSync(p).size;
      list.push(path.relative(OUT, p));
    }
  }
})(OUT);
fs.writeFileSync(mark, '');
fs.writeFileSync(
  path.join(path.dirname(OUT), 'pack-files.json'),
  JSON.stringify(list.map((f) => ({ as: f, path: path.join(OUT, f) }))),
);
console.log(`✔ ${OUT}：${n}ファイル・${(z / 1e6).toFixed(1)}MB`);
