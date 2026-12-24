// お試しページを組み立てる。まちトレ！の動作に要るファイルだけを、1つのフォルダにまとめる
// 公開中のゲームに入れる前に、別の場所に置いてタブレットで試すときに使う。
//
// 使い方：node tools/machitore/pack.mjs [--out フォルダ]
//   --out  省略すると assets/_report/machitore/pack（コミットしないフォルダ）。前にこの道具が作ったフォルダなら作りなおす
//   ファイルの一覧を、出力先の隣の pack-files.json に書き出す。[{ as: 置く場所, path: 手元の場所 }]
//
// ゲーム本体とは三つの点が違う。キャラのモデルは Draco 圧縮を解いておき、解凍用のプログラムを読みこめないページでも動く。
// 絵の読みこみには fetch を使わない。通信を止めたページでは、blob: の fetch も失敗するため。
// ?v= とホーム画面用のマニフェストは外す。
// three.js だけは cdn.jsdelivr.net から読む
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CHARACTERS } from '../../machitore/js/characters.js';
import { VARIANTS_PER_KEY } from '../../machitore/js/sound/recordings.js';
import { log, parseArgs } from '../pipeline/lib/util.mjs';
import { GAME, ROOT, readGame, scriptFiles } from './lib/files.mjs';

const GAME_FOLDERS = ['css', 'js', 'data', 'fonts', 'img'];
const MODEL_PRECISION = { quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }; // ビット数
const SEARCH_DESCRIPTION =
  'まちトレ！は、日本や世界を汽車でめぐり、名物のお店を買ってまちを育てる3Dのすごろくゲーム。さいころをふり、目的地をめざし、地理や算数のクイズに答える。1〜4人、小学生と家族むけ。A 3D travel board game about Japan and the world for kids.';

const args = parseArgs(process.argv.slice(2));
const outDir = path.resolve(args.out ?? path.join(ROOT, 'assets/_report/machitore/pack'));
// この道具が作ったフォルダの目印。目印のないフォルダは消さない
const markerFile = path.join(outDir, '.pack');

function prepareOutDir() {
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length) {
    if (!fs.existsSync(markerFile)) throw new Error(`ほかのファイルがあるので止めた：${outDir}`);
    fs.rmSync(outDir, { recursive: true });
  }
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(markerFile, '');
}

function write(file, content) {
  const target = path.join(outDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function replaceOrThrow(text, from, to) {
  if (!text.includes(from)) throw new Error(`書きかえる所が見つからない：${from}`);
  return text.replaceAll(from, to);
}

function copyGame() {
  for (const folder of GAME_FOLDERS) {
    fs.cpSync(path.join(GAME, folder), path.join(outDir, folder), {
      recursive: true,
      filter: (file) => !file.endsWith('.md'),
    });
  }
  const html = readGame('index.html')
    .replace(/\?v=[\w.-]+/g, '')
    .replace(/^.*rel="manifest".*\n/m, '');
  write(
    'index.html',
    replaceOrThrow(html, '</title>', `</title>\n<meta name="claude:search" content="${SEARCH_DESCRIPTION}">`),
  );
}

// お試しページでは assets/ がゲームと同じ階層に入るので、../ を1つ減らす
const moveAssetPaths = (source) => source.replace(/\.\.\/((?:\.\.\/)+assets\/)/g, '$1');

// モデルに入っている絵を、fetch を使う ImageBitmapLoader の代わりに、img 要素を使う TextureLoader で読ませる
const PLUGIN_START = 'loader.register(({ json }) => {';
const PLUGIN_START_WITH_TEXTURE_LOADER = [
  'loader.register((parser) => {',
  'const { json } = parser;',
  'parser.textureLoader = new THREE.TextureLoader(parser.options.manager);',
].join(' ');

function rewriteScripts() {
  let hasPlugin = false;
  for (const file of scriptFiles('js')) {
    const source = readGame(file);
    let rewritten = moveAssetPaths(source);
    if (rewritten.includes(PLUGIN_START)) {
      rewritten = rewritten.replaceAll(PLUGIN_START, PLUGIN_START_WITH_TEXTURE_LOADER);
      hasPlugin = true;
    }
    if (rewritten !== source) write(file, rewritten);
  }
  if (!hasPlugin) throw new Error(`書きかえる所が見つからない：${PLUGIN_START}`);
}

// js/sound/ のコードに名前が出てくる効果音と曲だけを入れる
function copySounds() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/audio/manifest.json'), 'utf8'));
  const soundCode = scriptFiles('js/sound').map(readGame).join('\n');
  const strings = [...new Set([...soundCode.matchAll(/'([^'\n]+)'/g)].map((match) => match[1]))];
  const effects = Object.fromEntries(
    strings
      .filter((name) => Object.hasOwn(manifest, name))
      .map((name) => [name, [manifest[name]].flat().slice(0, VARIANTS_PER_KEY)]),
  );
  const music = strings.filter((name) => name.startsWith('bgm/'));
  for (const file of new Set([...Object.values(effects).flat(), ...music])) {
    const source = path.join(ROOT, 'assets/audio', file);
    if (fs.existsSync(source)) write(`assets/audio/${file}`, fs.readFileSync(source));
    else log.warn(`音のファイルがない：${file}`);
  }
  write('assets/audio/manifest.json', JSON.stringify(effects));
}

// キャラのモデルの Draco 圧縮を解き、ゲームが使わない絵（凹凸、金属感、影）を外す
async function copyModels() {
  const require = createRequire(path.join(ROOT, 'tools/pipeline/package.json'));
  const { NodeIO, Logger, Verbosity } = require('@gltf-transform/core');
  const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
  const { prune, quantize } = require('@gltf-transform/functions');
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'draco3d.decoder': await require('draco3dgltf').createDecoderModule() });
  for (const file of new Set(Object.values(CHARACTERS).map((character) => character.file))) {
    const model = await io.read(path.join(ROOT, `assets/models/chars/${file}.glb`));
    model.setLogger(new Logger(Verbosity.ERROR));
    for (const material of model.getRoot().listMaterials()) {
      material.setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null);
    }
    for (const extension of model.getRoot().listExtensionsUsed()) {
      if (/draco|basisu/.test(extension.extensionName)) extension.dispose();
    }
    await model.transform(prune(), quantize(MODEL_PRECISION));
    write(`assets/models/chars/${file}.glb`, await io.writeBinary(model));
  }
}

function listFiles(folder = outDir) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name);
    return entry.isDirectory() ? listFiles(file) : [file];
  });
}

function writeFileList() {
  const files = listFiles().filter((file) => file !== markerFile);
  const entries = files.map((file) => ({ as: path.relative(outDir, file), path: file }));
  fs.writeFileSync(path.join(path.dirname(outDir), 'pack-files.json'), JSON.stringify(entries));
  const megabytes = files.reduce((sum, file) => sum + fs.statSync(file).size, 0) / 1e6;
  log.ok(`${outDir}：${files.length}ファイル・${megabytes.toFixed(1)}MB`);
}

prepareOutDir();
copyGame();
rewriteScripts();
copySounds();
await copyModels();
writeFileList();
