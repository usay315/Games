// パイプラインとゲームの計算のテスト。node --test tools/pipeline/test/ で動かす
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Document } from '@gltf-transform/core';
import { getBounds } from '@gltf-transform/functions';
import { getIO, optimize, inspect, normalizeDoc, alignLongDoc } from '../lib/glb.mjs';
import { validateFile, MIXAMO_CORE, boneCore } from '../lib/validate.mjs';
import { buildPayload, tposePayload } from '../lib/tripo.mjs';
import {
  sfxRequest,
  musicRequest,
  ttsRequest,
  post as audioPost,
  levels,
  findLoop,
  outFiles,
  robotFilters,
} from '../lib/audio.mjs';
import { stripComments, collectChars } from '../lib/fonts.mjs';
import { iconPath } from '../lib/icons.mjs';
import { totals, groupOf } from '../lib/budget.mjs';
import { levelsLUT, makeSky } from '../lib/polyhaven.mjs';
import sharp from 'sharp';
import { parseArgs, staleCredits } from '../lib/util.mjs';
import { ktx2Info, encodeImage, ktx2Options, pbrKTX2Maps } from '../lib/ktx2.mjs';
import { logoSVG, splitTitle } from '../../../js/logo.js';
import { KANJI_OK, kanjiOver } from '../lib/kanji.mjs';
import { overlapFrac, growing, summarize, VIEWPORTS } from '../lib/tour.mjs';
import { studioSummary, studioMarkdown } from '../lib/shots.mjs';
import {
  wilson,
  stat,
  realSecs,
  coinsOf,
  capsuleRuns,
  flagsOf,
  buildTasks,
  analyze,
  toMarkdown,
  REAL,
  MY_BUILDS,
  myDef,
} from '../lib/balance.mjs';
import { CONFIG as GAME_CONFIG } from '../../../js/config.js';
import { matchCoins } from '../../../js/coins.js';
import * as capsuleMod from '../../../js/capsule.js';
import * as gearsMod from '../../../js/gears.js';
import * as myMod from '../../../js/mychar.js';
import { CHARACTERS, START } from '../../../js/characters.js';
const MANIFEST = JSON.parse(fs.readFileSync(new URL('../../../assets/pipeline.json', import.meta.url), 'utf8'));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pipe-test-'));

// 箱の形。1辺が scale（m）で、中心が原点
function boxDoc(doc, name = 'box', scale = 1) {
  const p = [];
  const idx = [];
  const v = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ];
  for (const q of v) p.push(...q.map((x) => x * 0.5 * scale));
  for (const f of [
    [0, 1, 2, 0, 2, 3],
    [4, 6, 5, 4, 7, 6],
    [0, 4, 5, 0, 5, 1],
    [3, 2, 6, 3, 6, 7],
    [1, 5, 6, 1, 6, 2],
    [0, 3, 7, 0, 7, 4],
  ]) {
    idx.push(...f);
  }
  const buf = doc.getRoot().listBuffers()[0] || doc.createBuffer();
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(p)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial('mat').setRoughnessFactor(0.2).setMetallicFactor(0.9));
  return doc.createMesh(name).addPrimitive(prim);
}

// Mixamo 形式の骨と動き（Idle・Run）を持ち、正面が +Z の人形
async function riggedFixture(file, { flip = false, side = false } = {}) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('s');
  const pos = {
    Hips: [0, 1, 0],
    Spine: [0, 1.1, 0],
    Spine1: [0, 1.2, 0],
    Spine2: [0, 1.3, 0],
    Neck: [0, 1.5, 0],
    Head: [0, 1.6, 0],
    LeftShoulder: [0.1, 1.45, 0],
    LeftArm: [0.2, 1.45, 0],
    LeftForeArm: [0.45, 1.45, 0],
    LeftHand: [0.7, 1.45, 0],
    RightShoulder: [-0.1, 1.45, 0],
    RightArm: [-0.2, 1.45, 0],
    RightForeArm: [-0.45, 1.45, 0],
    RightHand: [-0.7, 1.45, 0],
    LeftUpLeg: [0.1, 0.95, 0],
    LeftLeg: [0.1, 0.5, 0],
    LeftFoot: [0.1, 0.08, 0],
    RightUpLeg: [-0.1, 0.95, 0],
    RightLeg: [-0.1, 0.5, 0],
    RightFoot: [-0.1, 0.08, 0],
  };
  const sgn = flip ? -1 : 1;
  const joints = {};
  // side は正面が +X を向いた形。Tripo のキャラの出力で起きる
  for (const [n, p] of Object.entries(pos)) {
    joints[n] = doc
      .createNode(`mixamorig:${n}`)
      .setTranslation(side ? [p[2], p[1], -p[0] * sgn] : [p[0] * sgn, p[1], p[2]]);
  }
  const root = doc.createNode('Armature');
  // 位置を調べるだけなので、骨を入れ子にしない
  for (const j of Object.values(joints)) root.addChild(j);
  const skin = doc.createSkin('skin');
  for (const j of Object.values(joints)) skin.addJoint(j);
  const body = doc
    .createNode('body')
    .setMesh(boxDoc(doc, 'body', 1))
    .setTranslation([0, 0.9, 0])
    .setScale([0.5, 1.8, 0.3]);
  scene.addChild(root).addChild(body);
  for (const name of ['Idle', 'Run']) {
    const buf = doc.getRoot().listBuffers()[0];
    const s = doc
      .createAnimationSampler()
      .setInput(
        doc
          .createAccessor()
          .setType('SCALAR')
          .setArray(new Float32Array([0, 1]))
          .setBuffer(buf),
      )
      .setOutput(
        doc
          .createAccessor()
          .setType('VEC3')
          .setArray(new Float32Array([0, 1, 0, 0, 1.05, 0]))
          .setBuffer(buf),
      );
    const c = doc.createAnimationChannel().setTargetNode(joints.Hips).setTargetPath('translation').setSampler(s);
    doc.createAnimation(name).addSampler(s).addChannel(c);
  }
  await (await getIO()).write(file, doc);
}

test('parseArgs：値を取らないスイッチは次の語を飲みこまず、値のある引数は = でも空白でも読む', () => {
  const p = (line) => parseArgs(line.split(' '));
  // id が --force の値になると、id なしとみなされて全部の素材を作ってしまう
  assert.deepEqual(p('build --force char.yu'), { _: ['build', 'char.yu'], force: true });
  assert.deepEqual(p('audio gen --dry-run --force sfx.just'), {
    _: ['audio', 'gen', 'sfx.just'],
    'dry-run': true,
    force: true,
  });
  assert.deepEqual(p('build char.yu --max-spend 2 --only fetch,optimize'), {
    _: ['build', 'char.yu'],
    'max-spend': '2',
    only: 'fetch,optimize',
  });
  assert.deepEqual(p('perf --query=ktx2=0 --secs=5'), { _: ['perf'], query: 'ktx2=0', secs: '5' });
  // 値を省ける引数は、値の形に合う語だけを取る
  assert.deepEqual(p('audio post --loop in.wav out.mp3'), { _: ['audio', 'post', 'in.wav', 'out.mp3'], loop: true });
  assert.deepEqual(p('audio post in.wav out.mp3 --loop best --robot 1.1'), {
    _: ['audio', 'post', 'in.wav', 'out.mp3'],
    loop: 'best',
    robot: '1.1',
  });
  assert.deepEqual(p('glb optimize --ktx2 in.glb out.glb'), {
    _: ['glb', 'optimize', 'in.glb', 'out.glb'],
    ktx2: true,
  });
  assert.equal(p('glb optimize in.glb out.glb --ktx2 200').ktx2, '200');
});

test('骨の名前の頭（mixamorig: など）を無視して比べる', () => {
  assert.equal(boneCore('mixamorig:Hips'), 'Hips');
  assert.equal(boneCore('mixamorig_LeftArm'), 'LeftArm');
  assert.equal(boneCore('mixamorig1:Head'), 'Head');
  assert.equal(boneCore('Spine2'), 'Spine2');
});

test('optimize：高さ・足元・中心をそろえ、つやを抑え、圧縮する', async () => {
  const doc = new Document();
  doc.createBuffer();
  const n = doc
    .createNode('n')
    .setMesh(boxDoc(doc, 'b', 3))
    .setTranslation([5, 7, -2]);
  doc.createScene('s').addChild(n);
  const raw = path.join(tmp, 'box.glb');
  const out = path.join(tmp, 'box_opt.glb');
  await (await getIO()).write(raw, doc);
  const r = await optimize(raw, out, { height: 2.2, roughMin: 0.6, metalMax: 0.2, compress: 'draco' });
  const st = await inspect(out);
  assert.ok(Math.abs(st.bounds.size[1] - 2.2) < 1e-3, `高さ ${st.bounds.size[1]}`);
  assert.ok(Math.abs(st.bounds.min[1]) < 1e-4, `足元 ${st.bounds.min[1]}`);
  assert.ok(Math.abs(st.bounds.min[0] + st.bounds.max[0]) < 1e-3, 'x の中心');
  assert.ok(st.extensions.includes('KHR_draco_mesh_compression'));
  assert.ok(st.materials[0].rough >= 0.6 - 1e-6 && st.materials[0].metal <= 0.2 + 1e-6);
  assert.ok(r.steps.some((s) => s.startsWith('normalize')));
});

test('optimize の colorOnly：色のテクスチャだけを残し、法線・粗さと金属・陰（AO）のテクスチャを外してつやなしにする', async () => {
  const doc = new Document();
  doc.createBuffer();
  let k = 0;
  const tex = async (n) => {
    // 絵ごとに模様を変える。同じ絵は1枚にまとめられ、1色だけの絵は係数に置きかえられるため
    const px = Buffer.alloc(8 * 8 * 4).map((_, i) => (i * 37 * ++k) % 256);
    return doc
      .createTexture(n)
      .setMimeType('image/png')
      .setImage(
        new Uint8Array(
          await sharp(px, { raw: { width: 8, height: 8, channels: 4 } })
            .png()
            .toBuffer(),
        ),
      );
  };
  const mesh = boxDoc(doc, 'b', 1);
  // UV がないと、絵は使われていないとみなされる
  const prim = mesh.listPrimitives()[0];
  prim.setAttribute(
    'TEXCOORD_0',
    doc
      .createAccessor()
      .setType('VEC2')
      .setArray(new Float32Array(16).map((_, i) => (i % 3) / 2))
      .setBuffer(doc.getRoot().listBuffers()[0]),
  );
  prim
    .getMaterial()
    .setBaseColorTexture(await tex('base'))
    .setNormalTexture(await tex('nrm'))
    .setMetallicRoughnessTexture(await tex('mr'))
    .setOcclusionTexture(await tex('ao'));
  doc.createScene('s').addChild(doc.createNode('n').setMesh(mesh));
  const raw = path.join(tmp, 'tex.glb');
  const out = path.join(tmp, 'tex_opt.glb');
  await (await getIO()).write(raw, doc);
  const r = await optimize(raw, out, { height: 1, compress: 'none', format: 'keep', colorOnly: true });
  const st = await inspect(out);
  assert.equal(st.textures.length, 1, '色のテクスチャ1枚だけが残る');
  assert.ok(st.materials[0].metal === 0 && st.materials[0].rough === 1, `つやなし ${JSON.stringify(st.materials[0])}`);
  assert.ok(r.steps.some((x) => x.startsWith('色のテクスチャだけ（3')));
});

test('optimize の ktx2：色と法線のテクスチャだけを KTX2 にし、GPU の量を1画素1バイトで数える', async () => {
  const doc = new Document();
  doc.createBuffer();
  let k = 0;
  const tex = async (n, w = 16) => {
    // 絵ごとに模様を変える。同じ絵は dedup で1枚にまとめられるため
    const s = ++k;
    const px = Buffer.alloc(w * w * 4).map((_, i) => (i * (29 + 2 * s) + s * 53 + (i >> 5) * s) % 256);
    return doc
      .createTexture(n)
      .setMimeType('image/png')
      .setImage(
        new Uint8Array(
          await sharp(px, { raw: { width: w, height: w, channels: 4 } })
            .png()
            .toBuffer(),
        ),
      );
  };
  const mesh = boxDoc(doc, 'b', 1);
  const prim = mesh.listPrimitives()[0];
  prim.setAttribute(
    'TEXCOORD_0',
    doc
      .createAccessor()
      .setType('VEC2')
      .setArray(new Float32Array(16).map((_, i) => (i % 3) / 2))
      .setBuffer(doc.getRoot().listBuffers()[0]),
  );
  prim
    .getMaterial()
    .setBaseColorTexture(await tex('base', 32))
    .setNormalTexture(await tex('nrm', 32))
    .setMetallicRoughnessTexture(await tex('mr', 32));
  doc.createScene('s').addChild(doc.createNode('n').setMesh(mesh));
  const raw = path.join(tmp, 'ktx.glb');
  const out = path.join(tmp, 'ktx_opt.glb');
  await (await getIO()).write(raw, doc);
  const r = await optimize(raw, out, { height: 1, compress: 'none', tex: 16, ktx2: { quality: 64 } });
  const st = await inspect(out);
  const by = (m) => st.textures.filter((t) => t.mime === m);
  assert.equal(by('image/ktx2').length, 2, `KTX2 は色と凹凸の2枚 ${JSON.stringify(st.textures)}`);
  assert.equal(by('image/webp').length, 1, '粗さと金属のテクスチャは WebP のまま');
  for (const t of st.textures) assert.ok(t.w === 16 && t.h === 16, `tex: 16 に縮めた大きさ ${t.w}x${t.h}`);
  assert.ok(Math.abs(st.texGPU - ((2 * 16 * 16 * 1 + 16 * 16 * 4) * 4) / 3) < 1, `GPU ${st.texGPU}`);
  assert.ok(st.extensions.includes('KHR_texture_basisu'));
  assert.ok(
    r.steps.some((x) => x.startsWith('KTX2 2枚（q64）')),
    r.steps.join(' / '),
  );
});

test('KTX2：絵の変換（上下の反転）、ヘッダーの読みとり、マニフェストの設定の重ね方', async () => {
  const png = await sharp(Buffer.alloc(8 * 4 * 3, 200), { raw: { width: 8, height: 4, channels: 3 } })
    .png()
    .toBuffer();
  const k = await encodeImage(png, { color: true, quality: 32, flipY: true });
  assert.deepEqual(ktx2Info(k), { w: 8, h: 4, levels: 4 });
  assert.equal(ktx2Info(png), null, 'KTX2 でない絵は null');
  const m = { ktx2: { _note: 'x', quality: 128, slots: 'baseColorTexture' } };
  assert.deepEqual(ktx2Options(m, undefined), { quality: 128, slots: 'baseColorTexture' }, '_ で始まる説明の欄は外す');
  assert.deepEqual(
    ktx2Options(m, { quality: 200 }),
    { quality: 200, slots: 'baseColorTexture' },
    '素材の設定で上書きする',
  );
  assert.equal(ktx2Options(m, false), undefined, 'false の素材は KTX2 にしない');
  assert.equal(ktx2Options({}, undefined), undefined, 'マニフェストに設定がなければ KTX2 にしない');
  assert.deepEqual(ktx2Options({}, true), {}, 'マニフェストに設定がなくても、素材が true なら既定の値を使う');
  const mc = {
    ktx2: {
      quality: 128,
      slots: 'baseColorTexture|normalTexture',
      contracts: { character: { slots: 'normalTexture', _why: 'x' } },
    },
  };
  assert.deepEqual(
    ktx2Options(mc, undefined, 'character'),
    { quality: 128, slots: 'normalTexture' },
    '種類ごとの設定で上書きし、contracts は結果に入れない',
  );
  assert.deepEqual(
    ktx2Options(mc, undefined, 'prop'),
    { quality: 128, slots: 'baseColorTexture|normalTexture' },
    '上書きのない種類は全体の設定のまま',
  );
  assert.deepEqual(
    ktx2Options(mc, { slots: 'baseColorTexture' }, 'character'),
    { quality: 128, slots: 'baseColorTexture' },
    '素材ごとの設定が最も優先される',
  );
});

test('質感の素材（pbr）の KTX2：source.maps から skip を除く。pbr でない素材や false は空になる', () => {
  const m = { ktx2: { quality: 128 } };
  const pbr = (ktx2) => ({ kind: 'pbr', source: { maps: ['diff', 'nor_gl', 'rough'] }, ktx2 });
  assert.deepEqual(pbrKTX2Maps(m, pbr(undefined)), ['diff', 'nor_gl', 'rough'], 'skip がなければ全部');
  assert.deepEqual(
    pbrKTX2Maps(m, pbr({ skip: ['diff'] })),
    ['nor_gl', 'rough'],
    'skip に書いた絵（画素を塗りかえる色のテクスチャ）は除く',
  );
  assert.deepEqual(pbrKTX2Maps(m, pbr(false)), [], 'false なら空');
  assert.deepEqual(pbrKTX2Maps({}, pbr(undefined)), [], 'マニフェストに設定がなければ空');
  assert.deepEqual(pbrKTX2Maps(m, { kind: 'sky', source: { maps: ['diff'] } }), [], 'pbr 以外は空');
});

test('optimize の align: long：斜めのラケットを、頭が -Y、面が Z、グリップの端が y = top の向きにそろえる', () => {
  const doc = new Document();
  const scene = doc.createScene('s');
  // ラケットの代わり。細い柄と広い頭を、頭が +X 側になるように並べて斜めに置く
  const holder = doc.createNode('holder').setRotation([0.2, 0.35, 0.1, 0.91]).setTranslation([3, 1, -2]);
  holder.addChild(
    doc.createNode('grip').setMesh(boxDoc(doc, 'grip')).setScale([0.3, 0.05, 0.03]).setTranslation([0.15, 0, 0]),
  );
  holder.addChild(
    doc.createNode('head').setMesh(boxDoc(doc, 'head')).setScale([0.32, 0.26, 0.03]).setTranslation([0.46, 0, 0]),
  );
  scene.addChild(holder);
  doc.getRoot().setDefaultScene(scene);
  const n = alignLongDoc(doc, { length: 0.6, top: 0.01 });
  const b = getBounds(scene);
  assert.ok(Math.abs(b.max[1] - 0.01) < 1e-4, `細い端は y=0.01（${b.max[1]}）`);
  assert.ok(Math.abs(b.max[1] - b.min[1] - 0.6) < 1e-4, '長さ 0.6');
  assert.ok(Math.abs(b.max[0] - (0.13 * n.scale) / 1) < 0.02, '幅（X）は頭の幅');
  assert.ok(b.max[2] - b.min[2] < 0.05, '厚み（Z）が最も薄い');
  // 頭が -Y 側なら、y の小さい半分のほうが X の幅が広い
  const pts = [];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    const m = node.getWorldMatrix();
    const pos = mesh.listPrimitives()[0].getAttribute('POSITION');
    const v = [0, 0, 0];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      pts.push([m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]]);
    }
  });
  const wide = (sel) => Math.max(...pts.filter(sel).map((p) => Math.abs(p[0])));
  assert.ok(wide((p) => p[1] < -0.3) > wide((p) => p[1] > -0.2) * 2, '頭が -Y 側');
});

test('validate：骨・動き・正面の向き・高さを判定する', async () => {
  const good = path.join(tmp, 'rig.glb');
  const bad = path.join(tmp, 'rig_flip.glb');
  await riggedFixture(good);
  await riggedFixture(bad, { flip: true });
  const c = { skinned: true, bones: 'mixamo', clips: ['idle', 'run', 'forehand'], clipsRequired: true, maxTris: 100 };
  const r = await validateFile(good, c, { height: 1.8 });
  const by = Object.fromEntries(r.checks.map((x) => [x.name, x]));
  assert.equal(by.bones.level, 'pass', by.bones.msg);
  assert.equal(by.facing.level, 'pass', by.facing.msg);
  assert.equal(by.height.level, 'pass', by.height.msg);
  assert.equal(by.clips.level, 'fail');
  assert.match(by.clips.msg, /forehand/);
  const r2 = await validateFile(bad, c, {});
  assert.equal(r2.checks.find((x) => x.name === 'facing').level, 'fail');
  // 横向き（正面が +X）の人形。左右の腕の X の差が小さくても見つけ、yaw -90 で直せる
  const side = path.join(tmp, 'rig_side.glb');
  const fixed = path.join(tmp, 'rig_side_fixed.glb');
  await riggedFixture(side, { side: true });
  const f3 = (await validateFile(side, c, {})).checks.find((x) => x.name === 'facing');
  assert.equal(f3.level, 'fail');
  assert.match(f3.msg, /yaw: -90/);
  // テスト用の人形は骨が形につながっておらず、optimize を通すと骨ごと消える。そこで、回す処理だけを試す
  const io = await getIO();
  const sd = await io.read(side);
  normalizeDoc(sd, { yaw: -90 });
  await io.write(fixed, sd);
  assert.equal(
    (await validateFile(fixed, c, {})).checks.find((x) => x.name === 'facing').level,
    'pass',
    '骨ごと回るので、回したあとは正面 +Z',
  );
  assert.equal(MIXAMO_CORE.length, 20);
});

test('budget：onScreen の組は、重い順に同時に出る数だけ数える。ダウンロードは、最初に読む分と選ぶと読む分を分ける', () => {
  const rows = [
    { id: 'tree.round', tris: 1000, draws: 1, texGPU: 10, bytes: 100 },
    { id: 'char.yu', tris: 14000, draws: 1, texGPU: 64, bytes: 1000 },
    { id: 'char.gaku', tris: 13000, draws: 2, texGPU: 16, bytes: 800 },
    { id: 'char.rex', tris: 15000, draws: 1, texGPU: 16, bytes: 900 },
    { id: 'char.kage', missing: true },
    { id: 'bgm.menu', bytes: 50 },
    // 選んだときだけ読む素材は、download ではなく select に数える
    { id: 'sky.night', bytes: 300, select: true },
    // 絵と三角形は、onScreen の組で数える
    { id: 'char.my_cat', tris: 15000, draws: 1, texGPU: 8, bytes: 700, select: true },
  ];
  const all = totals(rows);
  assert.deepEqual(all, { tris: 58000, draws: 6, texGPU: 114, download: 2850, select: 1000 });
  const two = totals(rows, { 'char.': 2 });
  assert.deepEqual(two, {
    tris: 1000 + 15000 + 15000,
    draws: 1 + 2 + 1,
    texGPU: 10 + 64 + 16,
    download: 2850,
    select: 1000,
  });
  assert.equal(groupOf('char.rex', { 'char.': 2, _note: 'x' }), 'char.');
  assert.equal(groupOf('crowd.kid', { 'char.': 2 }), null);
});

test('空の絵（kind: sky）：レベル補正の表は、黒以下が 0、白以上が 255 になり、ガンマで暗い所がより暗くなる', () => {
  const [r, g, b] = levelsLUT({ black: [60, 60, 40], white: 255, gamma: 2 });
  assert.equal(r[60], 0);
  assert.equal(r[0], 0);
  assert.equal(r[255], 255);
  assert.ok(b[60] > 0, '色ごとに黒の位置を変えられる');
  assert.equal(levelsLUT({ black: 60 })[0][158], 128, 'ガンマ 1 なら、黒と白の中間は 128');
  assert.equal(r[158], 64, 'ガンマ 2 なら、中間は 1/4 の明るさ');
  for (let i = 1; i < 256; i++) assert.ok(g[i] >= g[i - 1], '明るさの順は変わらない');
  assert.deepEqual([...levelsLUT()[0]], [...Array(256).keys()], '何も渡さなければ、そのままの表');
});

test('空の絵（kind: sky）：上半分を切り出して幅を合わせ、色を整える', async () => {
  const src = path.join(tmp, 'sky_src.png');
  const dst = path.join(tmp, 'sky', 'sky_out.jpg');
  // 上半分が空（明るい青）、下半分が地面（茶色）の 2:1 の絵
  const W = 64;
  const H = 32;
  const px = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) px.set(y < H / 2 ? [120, 160, 220] : [110, 80, 40], (y * W + x) * 3);
  }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } })
    .png()
    .toFile(src);
  const size = await makeSky(src, dst, { width: 32, levels: { black: 100, gamma: 1 }, tint: [1, 1, 1] });
  assert.ok(size > 0);
  const { data, info } = await sharp(dst).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 32);
  assert.equal(info.height, 8, '上半分だけになる（2:1 の絵なら高さは幅の 1/4）');
  const mid = ((info.height / 2) * info.width + info.width / 2) * info.channels;
  assert.ok(
    data[mid + 2] > 150 && data[mid] < 70,
    `空の色だけが残り、黒の位置で暗くなる（${data.slice(mid, mid + 3).join(',')}）`,
  );
});

test('credits：マニフェストから消して、ファイルもない素材の出典だけ消す', () => {
  const all = [
    // 消えるのは、マニフェストになく、ファイルもないこの1つだけ
    { file: 'assets/models/chars/pico.glb' },
    { file: 'assets/models/chars/rui.glb' }, // マニフェストにある
    { file: 'models/tripo_yu_design.png' }, // ファイルがある
    { file: 'assets/_raw/models/pico.glb' }, // 元データ
  ];
  const outs = new Set(['assets/models/chars/rui.glb']);
  const has = new Set(['models/tripo_yu_design.png']);
  assert.deepEqual(
    staleCredits(all, outs, (f) => has.has(f)).map((c) => c.file),
    ['assets/models/chars/pico.glb'],
  );
});

test('tripo：プロンプトに絵柄の一文を付ける（キャラはキャラ用も）', () => {
  const m = {
    style: { suffix: ', STYLE', negative: 'NEG', characterSuffix: ', TPOSE' },
    tripo: { model_version: 'v3.1-20260211', pbr: true, smart_low_poly: true },
  };
  const prop = buildPayload(m, {
    id: 'p',
    contract: 'prop',
    source: { tripo: { mode: 'text', prompt: 'a chair', face_limit: 5000 } },
  });
  assert.equal(prop.route, '/v3/generation/text-to-model');
  assert.equal(prop.payload.prompt, 'a chair, STYLE');
  assert.equal(prop.payload.negative_prompt, 'NEG');
  assert.equal(prop.payload.face_limit, 5000);
  assert.equal(prop.payload.model, 'v3.1-20260211');
  const ch = buildPayload(m, { id: 'c', contract: 'character', source: { tripo: { mode: 'text', prompt: 'a kid' } } });
  assert.equal(ch.payload.prompt, 'a kid, TPOSE, STYLE');
  const img = buildPayload(m, {
    id: 'i',
    contract: 'character',
    source: { tripo: { mode: 'image', image: 'x.png', model_version: 'P2-20260801' } },
  });
  assert.equal(img.route, '/v3/generation/image-to-model');
  assert.equal(img.payload.input, '@file:x.png');
  assert.equal(img.payload.model, 'P2-20260801');
});

test('tripo：T ポーズの絵のリクエスト（1枚の絵とテンプレート、または複数の絵と指示）', () => {
  const one = tposePayload({ tpose: { from: 'a.png' } });
  assert.deepEqual(one, { input: '@file:a.png', template: 't_pose' });
  const many = tposePayload({ tpose: { inputs: ['style.png', 'ref.png'], prompt: 'draw it' } });
  assert.deepEqual(many, { inputs: ['@file:style.png', '@file:ref.png'], prompt: 'draw it' });
  assert.throws(() => tposePayload({ tpose: { inputs: ['a.png'] } }), /prompt/);
});

test('elevenlabs：送る中身（効果音・BGM・声）', () => {
  const m = {
    elevenlabs: { sfx_model: 'eleven_text_to_sound_v2', music_model: 'music_v1', output_format: 'mp3_44100_128' },
  };
  const s = sfxRequest(m, { text: 'pop', duration: 0.5, loop: true });
  assert.equal(s.path, '/v1/sound-generation');
  assert.deepEqual(s.body, {
    text: 'pop',
    duration_seconds: 0.5,
    prompt_influence: 0.5,
    loop: true,
    model_id: 'eleven_text_to_sound_v2',
  });
  const b = musicRequest(m, { prompt: 'happy', length_ms: 30000 });
  assert.equal(b.path, '/v1/music');
  assert.deepEqual(b.body, { prompt: 'happy', music_length_ms: 30000, force_instrumental: true, model_id: 'music_v1' });
  const v = ttsRequest(m, { tts: 'やった！', voice: 'abc123', settings: { stability: 0.3 } });
  assert.equal(v.path, '/v1/text-to-speech/abc123');
  assert.deepEqual(v.body, {
    text: 'やった！',
    model_id: 'eleven_multilingual_v2',
    voice_settings: { stability: 0.3 },
  });
  assert.throws(() => ttsRequest(m, { tts: 'x' }), /voice/);
});

test('fonts：使う文字を集める（コメントの文字は入れない・文字列の中の // は残す）', () => {
  const js = "// 注釈の漢字\nconst a = 'しあい'; /* 説明の字 */ const u = 'https://x.y/z'; const t = `画質${a}`;";
  const html = '<!-- 見えない --><b>スタート</b><style>/* 色 */ .x{}</style>';
  assert.equal(stripComments('a // b\nc'), 'a \nc');
  assert.ok(stripComments(js).includes("'https://x.y/z'"));
  const cs = collectChars([js, html], '★');
  for (const ch of 'しあい画質スタート★AZ09!') assert.ok(cs.includes(ch), ch);
  for (const ch of '注釈漢字説明見色') assert.ok(!cs.includes(ch), ch);
  assert.equal(new Set(cs).size, cs.length); // 重複がない
});

test('fonts：CSS は content の文字だけを集め、コメントの文字は入れない', () => {
  const css =
    "/* 見出しの字 */\n.a::after { content: 'いかり'; } /* it's 余白 */\n.b { background: url(https://x.y/z.png); }";
  assert.equal(collectChars([css]), `${collectChars([])}いかり`.split('').sort().join(''));
});

test('icons：ロゴの SVG（名前を2行に分ける・アイコンは正方形）と、大きさごとの書き出し先', () => {
  assert.deepEqual(splitTitle('フィーバー！ラリーカップ'), ['フィーバー！', 'ラリーカップ']);
  assert.deepEqual(splitTitle('テニスカップ'), ['テニスカップ', '']);
  const t = logoSVG({ title: 'フィーバー！ラリーカップ', titleEn: 'FEVER RALLY CUP' });
  assert.ok(t.startsWith('<svg') && t.includes('ラリーカップ') && t.includes('FEVER RALLY CUP'));
  const i = logoSVG({ title: 'フィーバー！ラリーカップ', short: 'フィーバーカップ', mode: 'icon', id: 'ic' });
  assert.ok(i.includes('viewBox="0 0 512 512"') && i.includes('>フィーバー<') && i.includes('>カップ<'));
  assert.equal(iconPath({ out: 'assets/icons/icon-512.png' }, 180), 'assets/icons/icon-180.png');
});

test('audio post：前後の無音を切り、ピークをそろえる', () => {
  const src = path.join(tmp, 'tone.wav');
  const out = path.join(tmp, 'tone.mp3');
  // 0.3秒の無音、0.5秒の小さい音、0.3秒の無音
  spawnSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=mono:d=0.3',
    '-f',
    'lavfi',
    '-i',
    'sine=f=440:d=0.5',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=mono:d=0.3',
    '-filter_complex',
    '[1]volume=-20dB[t];[0][t][2]concat=n=3:v=0:a=1',
    src,
  ]);
  return audioPost(src, out, { trim: true, peak: -1, mono: true }).then((r) => {
    assert.ok(r.duration < 0.65 && r.duration > 0.45, `長さ ${r.duration}`);
    assert.ok(Math.abs(levels(out).max - -1) < 1.0, `ピーク ${levels(out).max}`);
  });
});

test('audio post の fadeOut：終わりだけが小さくなり、初めの大きさは変わらない', async () => {
  const src = path.join(tmp, 'long.wav');
  const out = path.join(tmp, 'long-fade.wav');
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=440:d=2', src]);
  const r = await audioPost(src, out, { fadeOut: 0.5 });
  assert.ok(Math.abs(r.duration - 2) < 0.02, `長さ ${r.duration}`);
  // 書いた音の from 秒から 0.1秒だけを切り出して、ピーク（dBFS）を測る
  const peakAt = (file, from) => {
    const part = path.join(tmp, 'part.wav');
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-t', '0.1', '-i', file, part]);
    return levels(part).max;
  };
  assert.ok(Math.abs(peakAt(out, 0) - peakAt(src, 0)) < 0.2, '初めは元の大きさ');
  assert.ok(Math.abs(peakAt(out, 1.3) - peakAt(src, 1.3)) < 0.2, '小さくし始める前は元の大きさ');
  assert.ok(peakAt(out, 1.88) < peakAt(src, 1.88) - 10, '終わりは小さい');
});

test('audio post robot：ロボットの声（高さを上げて少し短くし、反響を重ねる）', () => {
  assert.deepEqual(robotFilters(1.1).slice(0, 2), ['asetrate=44100*1.1', 'aresample=44100']);
  const src = path.join(tmp, 'say.wav');
  const out = path.join(tmp, 'say.mp3');
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=f=300:d=1.0:sample_rate=44100', src]);
  return audioPost(src, out, { robot: 1.25, peak: -1, mono: true }).then((r) => {
    assert.ok(r.duration < 0.95 && r.duration > 0.7, `長さ ${r.duration}（1秒 ÷ 1.25 ＋ 反響）`);
    assert.ok(Math.abs(levels(out).max - -1) < 1.0, `ピーク ${levels(out).max}`);
  });
});

test('audio outFiles：複数作る音は、名前に 0・1・2 … が付く（budget と status が数える）', () => {
  const many = outFiles({ out: 'assets/audio/sfx/just.mp3', source: { elevenlabs: { variations: 3 } } }).map((f) =>
    path.basename(f),
  );
  assert.deepEqual(many, ['just0.mp3', 'just1.mp3', 'just2.mp3']);
  const one = outFiles({ out: 'assets/audio/bgm/match.mp3', source: { elevenlabs: {} } }).map((f) => path.basename(f));
  assert.deepEqual(one, ['match.mp3']);
});

test('audio findLoop：拍のある曲で、1小節の長さの倍数の所でつなぐ', () => {
  // 1小節 1.7秒（4拍、拍ごとに強さと高さが違う）をくり返す 24秒の曲。初めの 0.8秒は、別の音の前奏
  const sr = 11025;
  const bar = 1.7;
  const n = Math.round(24 * sr);
  const x = new Float32Array(n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (t < 0.8) {
      x[i] = 0.3 * rnd();
      continue;
    }
    const tb = (t - 0.8) % bar;
    const beat = Math.floor(tb / (bar / 4));
    const tt = tb - beat * (bar / 4);
    const amp = [1, 0.4, 0.7, 0.4][beat];
    const f = [220, 330, 262, 392][beat];
    x[i] = amp * Math.exp(-tt * 18) * (0.6 * rnd() + Math.sin(2 * Math.PI * f * t));
  }
  const L = findLoop(x, sr);
  const bars = (L.end - L.start) / bar;
  assert.ok(L.start < 6 && L.end > 24 - 16, `start ${L.start} end ${L.end}`);
  assert.ok(
    Math.abs(bars - Math.round(bars)) < 0.01,
    `ループの長さ ${(L.end - L.start).toFixed(3)}秒 ＝ ${bars.toFixed(3)}小節`,
  );
  assert.ok(L.score > 0.9, `似ている度合い ${L.score}`);
});

test('browser：偽の生成サイトを操作し、ダウンロードを素材 id の名前で受け取る', async (t) => {
  const { startServer } = await import('../lib/server.mjs');
  const { run } = await import('../lib/browser.mjs');
  const { abs } = await import('../lib/util.mjs');
  const { server, url } = await startServer();
  process.env.FAKE_STUDIO_URL = `${url}/tools/pipeline/test/fixtures/fake-studio.html`;
  process.env.PIPE_HOME = path.join(tmp, 'home');
  const dest = abs('assets/_inbox/tree.tall.glb');
  try {
    let done;
    try {
      done = await run('fake-studio', ['tree.tall'], { noBuild: true });
    } catch (e) {
      if (/Executable doesn't exist|browserType.launch/.test(e.message)) return t.skip('ブラウザがない');
      throw e;
    }
    assert.deepEqual(done, ['tree.tall']);
    assert.ok(fs.existsSync(dest), 'assets/_inbox/tree.tall.glb ができる');
    assert.deepEqual(fs.readFileSync(dest), fs.readFileSync(new URL('./fixtures/box.glb', import.meta.url)));
  } finally {
    fs.rmSync(dest, { force: true });
    server.close();
  }
});

test('tripo：偽の API で、生成とダウンロード、使った量の記録、上限での停止、二重に送らないことを確かめる', async () => {
  const http = await import('node:http');
  const tripo = await import('../lib/tripo.mjs');
  const glb = fs.readFileSync(new URL('./fixtures/box.glb', import.meta.url));
  const sharp = (await import('sharp')).default;
  const jpg = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#88ccff' } })
    .jpeg()
    .toBuffer(); // わざと JPEG で返す
  let bal = 1000;
  let n = 0;
  let up = 0;
  let usd = false; // true なら残高を USD で返す
  const auth = [];
  const sent = [];
  const posted = [];
  const kind = {};
  const server = http.createServer((req, res) => {
    const ok = (data) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ code: 0, data }));
    };
    const files = `http://127.0.0.1:${server.address().port}/files`;
    auth.push([req.url, req.headers.authorization]);
    if (req.url === '/v3/account/balance') {
      return ok(
        usd
          ? { balance: bal, currency: 'USD', frozen: 0, balance_amount: (bal / 100).toFixed(2), frozen_amount: '0.00' }
          : { balance: bal, frozen: 0 },
      );
    }
    if (req.method === 'POST' && req.url === '/v3/generation/text-to-model') {
      let body = '';
      req.on('data', (c) => (body += c));
      return req.on('end', () => {
        sent.push(JSON.parse(body));
        bal -= 30;
        ok({ task_id: `t${++n}` });
      });
    }
    if (req.method === 'POST' && req.url === '/v3/files') {
      req.resume();
      return req.on('end', () => ok({ file_token: `ft${++up}` }));
    }
    if (req.method === 'POST' && /^\/v3\/(generation|animations)\//.test(req.url)) {
      let body = '';
      req.on('data', (c) => (body += c));
      return req.on('end', () => {
        const id = `t${++n}`;
        posted.push([req.url, JSON.parse(body), id]);
        kind[id] = req.url;
        bal -= req.url.endsWith('image-to-image') ? 5 : 30;
        ok({ task_id: id });
      });
    }
    if (req.url.startsWith('/v3/tasks/')) {
      const id = req.url.split('/').pop();
      return ok({
        task_id: id,
        status: 'success',
        progress: 100,
        output: kind[id]?.endsWith('image-to-image')
          ? { generated_image_url: `${files}/i.jpg` }
          : { model_url: `${files}/m.glb` },
      });
    }
    if (req.url === '/files/m.glb') return res.end(glb);
    if (req.url === '/files/i.jpg') return res.end(jpg);
    res.statusCode = 404;
    res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { ...process.env };
  Object.assign(process.env, {
    TRIPO_BASE_URL: `http://127.0.0.1:${server.address().port}`,
    TRIPO_API_KEY: 'test-key',
    PIPE_TRIPO_TASKS: path.join(tmp, 'tasks.json'),
  });
  try {
    const m = { style: { suffix: ', STYLE' }, tripo: {} };
    const asset = (id) => ({
      id,
      contract: 'prop',
      source: { tripo: { mode: 'text', prompt: id } },
      raw: path.join(tmp, `${id}.glb`),
    });
    tripo.setBudget({ caps: { credits: 50 } });
    await tripo.generateAsset(m, asset('a'));
    assert.deepEqual(fs.readFileSync(path.join(tmp, 'a.glb')), glb, 'できたモデルを raw に保存する');
    assert.equal(sent[0].prompt, 'a, STYLE');
    assert.ok(
      auth.filter(([u]) => u.startsWith('/v3/')).every(([, h]) => h === 'Bearer test-key'),
      'API には鍵を付ける',
    );
    assert.ok(
      auth.filter(([u]) => u.startsWith('/files/')).every(([, h]) => !h),
      'ダウンロード先には鍵を渡さない',
    );
    const rec = JSON.parse(fs.readFileSync(path.join(tmp, 'tasks.json'), 'utf8'));
    assert.equal(rec.a.generate, 't1');
    assert.equal(rec.a.generate_cost, 30, '残高の差で使った量を記録する');
    assert.equal(rec.a.cost_unit, 'credits');
    // 30 使ったので、次も 30 かかると上限 50 を超える。送らずに止まる
    await assert.rejects(tripo.generateAsset(m, asset('b')), (e) => e.budget === true);
    assert.equal(n, 1, '上限のときは送らない');
    // 同じ素材をもう一度頼むと、前の仕事を使い回して送らない
    tripo.setBudget({ caps: { credits: 1000 } });
    await tripo.generateAsset(m, asset('a'));
    assert.equal(n, 1, '二重に送らない');
    // 残高が USD のアカウントでは、上限も USD で数える。偽の API では1回に $0.30 減る
    usd = true;
    tripo.setBudget({ caps: { credits: 1000 } });
    await assert.rejects(
      tripo.generateAsset(m, asset('c')),
      (e) => e.budget && /USD/.test(e.message),
      'USD の上限が書かれていなければ送らない',
    );
    assert.equal(n, 1);
    tripo.setBudget({ caps: { USD: 0.5 } });
    await tripo.generateAsset(m, asset('c'));
    const rc = JSON.parse(fs.readFileSync(path.join(tmp, 'tasks.json'), 'utf8')).c;
    assert.equal(rc.generate_cost, 0.3);
    assert.equal(rc.cost_unit, 'USD');
    await assert.rejects(
      tripo.generateAsset(m, asset('d')),
      (e) => e.budget === true,
      '$0.30＋$0.30 は上限 $0.50 を超えるので止まる',
    );
    assert.equal(n, 2);
    assert.deepEqual(tripo.money({ balance: 0, currency: 'USD', balance_amount: '12.34' }), {
      value: 12.34,
      unit: 'USD',
    });

    // キャラは、先に T ポーズの絵を作って止まる。2回目の実行で 3D・骨・動きを作る
    const design = path.join(tmp, 'design.png');
    fs.writeFileSync(
      design,
      await sharp({ create: { width: 8, height: 8, channels: 3, background: '#ffffff' } })
        .png()
        .toBuffer(),
    );
    const tposeImg = path.join(tmp, '_design', 'yu_tpose.png');
    const mc = {
      style: {},
      tripo: {
        rig: { rig_type: 'biped', spec: 'mixamo' },
        animations: ['preset:idle', 'preset:run'],
        retarget: { _note: 'メモ' },
      },
    };
    const ch = {
      id: 'yu',
      contract: 'character',
      source: {
        tripo: { mode: 'image', image: tposeImg, tpose: { from: design, _note: 'メモ' }, rig: true, animate: true },
      },
      raw: path.join(tmp, 'yu.glb'),
    };
    const dry = await tripo.generateAsset(mc, ch, { dryRun: true });
    assert.deepEqual(
      dry.plan.map((p) => p.step),
      ['tpose', 'generate', 'rig', 'animate'],
      'dry-run に T ポーズの段も出る',
    );
    tripo.setBudget({ caps: { USD: 3 } });
    const r1 = await tripo.generateAsset(mc, ch);
    assert.equal(r1.review, tposeImg, '絵ができたら止まる');
    const [route1, body1] = posted.at(-1);
    assert.equal(route1, '/v3/generation/image-to-image');
    assert.equal(body1.template, 't_pose');
    assert.match(body1.input, /^ft\d+$/, '元の絵をアップロードして file_token で渡す');
    assert.equal((await sharp(tposeImg).metadata()).format, 'png', '返ってきた絵（JPEG）を PNG にして置く');
    assert.ok(!fs.existsSync(ch.raw), '絵を見るまで 3D は作らない');
    const r2 = await tripo.generateAsset(mc, ch);
    assert.equal(r2.raw, ch.raw);
    assert.deepEqual(
      posted.slice(-3).map((p) => p[0]),
      ['/v3/generation/image-to-model', '/v3/animations/rig', '/v3/animations/retarget'],
    );
    assert.equal(posted.filter((p) => p[0].endsWith('image-to-image')).length, 1, 'T ポーズの絵は二度作らない');
    const [, gen, genId] = posted.at(-3);
    const [, rig, rigId] = posted.at(-2);
    const [, ret] = posted.at(-1);
    assert.match(gen.input, /^ft\d+$/, 'T ポーズの絵から 3D を作る');
    assert.deepEqual(rig, { input: genId, rig_type: 'biped', spec: 'mixamo' });
    assert.deepEqual(
      ret,
      { input: rigId, animations: ['preset:idle', 'preset:run'], export_with_geometry: true, animate_in_place: true },
      '動きは形つきで、その場で動く。メモ（_note）は送らない',
    );
    const ry = JSON.parse(fs.readFileSync(path.join(tmp, 'tasks.json'), 'utf8')).yu;
    assert.equal(ry.tpose_cost, 0.05);
    assert.deepEqual([ry.generate_cost, ry.rig_cost, ry.animate_cost], [0.3, 0.3, 0.3]);
  } finally {
    for (const k of ['TRIPO_BASE_URL', 'TRIPO_API_KEY', 'PIPE_TRIPO_TASKS']) {
      if (k in env) process.env[k] = env[k];
      else delete process.env[k];
    }
    server.close();
  }
});

test('全画面の自動巡回：漢字の表、重なり、増え続けの判定、まとめ', () => {
  assert.equal(KANJI_OK.size, 440, '小学1〜3年の440字');
  assert.deepEqual(
    kanjiOver('練習で 強い 相手と 試合・優勝・試合'),
    ['試', '優'],
    '3年生までの字は通し、同じ字は1回だけ返す',
  );
  assert.deepEqual(kanjiOver('ゆうしょう！ ABC 123'), []);
  const r = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h });
  assert.equal(overlapFrac(r(0, 0, 10, 10), r(20, 0, 10, 10)), 0, '離れている');
  assert.equal(overlapFrac(r(0, 0, 10, 10), r(5, 0, 10, 10)), 0.5, '半分重なる');
  assert.equal(overlapFrac(r(0, 0, 100, 100), r(10, 10, 10, 10)), 1, '小さいほうが全部入る');
  assert.equal(growing([100, 120, 130, 140, 150]), true, '2回目から増え続ける');
  assert.equal(
    growing([112, 119, 118, 123, 126, 131, 132, 133, 133]),
    false,
    '初めて出る形で増えたあと、最後は止まった',
  );
  assert.equal(growing([100, 130, 130, 130, 130]), false, '読みこみのあとは同じ');
  assert.equal(growing([100, 130, 140, 135, 150]), false, '途中で減った');
  assert.equal(growing([100, 130, 131, 131.5]), false, '増え方が小さい');
  assert.equal(VIEWPORTS.length, 6);
  const a = (o = {}) => ({
    outside: [],
    small: [],
    overlap: [],
    covered: [],
    overflow: [],
    textOutside: [],
    kanji: {},
    ...o,
  });
  const sum = summarize({
    viewports: [
      {
        id: 'x',
        name: 'X',
        errors: ['e'],
        shots: [
          { audit: a({ small: [{}, {}], kanji: { 試: '試合' } }), longSounds: [48, 21] },
          { audit: a({ kanji: { 試: '試合', 優: '優勝' }, covered: [{}] }), longSounds: [48, 48, 21] },
        ],
      },
    ],
  })[0];
  assert.deepEqual(
    [sum.shots, sum.small, sum.covered, sum.kanji, sum.kanjiChars, sum.longSounds, sum.errors],
    [2, 2, 1, 2, '試優', 3, 1],
  );
});

test('自動バランス監査：勝率の信頼区間、集計、コイン、カプセル、気になる所、報告書', () => {
  // 信頼区間
  assert.deepEqual(wilson(0, 0), { p: 0, lo: 0, hi: 0 });
  const w = wilson(5, 10);
  assert.equal(w.p, 0.5);
  assert.ok(Math.abs(w.lo - 0.237) < 0.002 && Math.abs(w.hi - 0.763) < 0.002);
  assert.ok(wilson(10, 10).hi === 1 && wilson(10, 10).lo > 0.6);
  // 試合の集計と、演出を含めた長さ
  const g = (won, o = {}) => ({
    won,
    done: true,
    secs: 60,
    rally: 6,
    maxRally: 10,
    just: 4,
    mySpecials: 1,
    cpuSpecials: 0,
    miracles: 0,
    happen: null,
    ...o,
  });
  const st = stat([g(true), g(false), g(true, { happen: 'hop', mySpecials: 3 })]);
  assert.equal(st.n, 3);
  assert.equal(st.won, 2);
  assert.equal(realSecs(g(true)), 60 + REAL.match + REAL.special);
  assert.equal(realSecs(g(true, { happen: 'hop', mySpecials: 0 })), 60 + REAL.match + REAL.happen);
  // コイン
  const CC = GAME_CONFIG.coins;
  assert.equal(coinsOf(matchCoins, CC, { won: false }, { mode: 'free' }), CC.lose);
  assert.equal(
    coinsOf(matchCoins, CC, { won: true }, { mode: 'tower', floor: 3, boss: true }),
    CC.tower.base + CC.tower.perFloor * 3 + CC.tower.boss,
  );
  assert.equal(coinsOf(matchCoins, CC, { won: true, happen: 'big' }, { mode: 'surv' }), CC.surv.win + CC.happen);
  // カプセルの回数。最初の4人のほかに8人を当て、12人をレベル5まで4回ずつ上げる回数より少なくならない。同じ乱数なら結果も同じ
  const seeded = (n) => () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  const a = capsuleRuns(capsuleMod, GAME_CONFIG.capsule, 50, seeded(7));
  const b = capsuleRuns(capsuleMod, GAME_CONFIG.capsule, 50, seeded(7));
  assert.deepEqual(a, b);
  assert.ok(a.all.mean >= 8 && a.done.mean >= 8 + 12 * 4 && a.all.p90 >= a.all.mean * 0.9);
  // 最初の4人は全員がそろう前にレベル5になることがあり、そのあとに当たるとコインが半分戻る
  const full = a.all.mean * GAME_CONFIG.capsule.cost;
  assert.ok(a.all.coins <= full && a.all.coins > full * 0.8);
  // 作られる試合の数
  const meta = {
    roster: ['yu', 'gaku', 'haru'],
    start: ['yu', 'gaku'],
    tower: [{ floor: 1 }, { floor: 2 }],
    happen: ['big'],
    skills: ['normal'],
  };
  const T = buildTasks(['chars', 'tower', 'happen'], meta, 0.25, ['normal']);
  assert.equal(T.filter((t) => t.suite === 'chars').length, 3 * 2 * 4);
  assert.equal(T.filter((t) => t.suite === 'floor').length, 2 * 8);
  assert.equal(T.filter((t) => t.suite === 'happen').length, 2 * 15);
  // floor は階ごとの試合だけで、1階から登る試合（climb）を含まない
  const TF = buildTasks(['floor'], meta, 0.25, ['normal']);
  assert.equal(TF.filter((t) => t.suite === 'floor').length, 2 * 8);
  assert.equal(TF.filter((t) => t.suite === 'climb').length, 0);
  assert.ok(T.filter((t) => t.suite === 'climb').length > 0);
  assert.ok(T.filter((t) => t.suite === 'chars').every((t) => t.o.me !== t.o.cpu));
  // ギア。ハードコート・晴れでは全部のギアを、得意な場所（クレー、雨）ではそのギアと標準のギアだけを試す
  const TG = buildTasks(
    ['gear'],
    { ...meta, gear: { racket: ['std', 'big'], shoes: ['std', 'spike', 'robo'] } },
    0.05,
    ['normal'],
  );
  const per = (tag, cond) => TG.filter((t) => t.tag === tag && t.cond === cond).length;
  assert.equal(per('std', 'hard.sunny'), 4);
  assert.equal(per('racket.big', 'hard.sunny'), 4);
  assert.equal(per('shoes.spike', 'clay.sunny'), 4);
  assert.equal(per('std', 'hard.rain'), 4);
  assert.equal(per('racket.big', 'clay.sunny'), 0);
  assert.equal(TG.length, 4 * (4 + 2 + 2));
  assert.deepEqual(TG.find((t) => t.tag === 'shoes.spike').o.gear, { racket: 'std', shoes: 'spike' });
  assert.ok(TG.every((t) => t.o.me !== t.o.cpu && t.o.skill === 'normal'));
  // 信頼区間が平均を含むとき（偶然かもしれないとき）は、気になる所に出さない
  const S = (p, n) => ({ ...wilson(Math.round(p * n), n), n });
  const rep = (me, n) => ({
    chars: { avgMe: 0.6, avgVs: 0.6, rows: [{ name: 'ユウ', type: 'バランス', me: S(me, n), vs: S(0.6, n) }] },
  });
  assert.equal(flagsOf(rep(0.9, 200)).length, 1);
  assert.equal(flagsOf(rep(0.9, 6)).length, 0);
  const tower = {
    tower: {
      floors: [
        { floor: 1, skills: { normal: S(0.9, 60), beginner: S(0.8, 60) } },
        { floor: 2, skills: { normal: S(0.3, 60) } },
      ],
    },
  };
  assert.match(flagsOf(tower)[0].text, /2階で急に難しくなる/);
  // 集計から報告書まで。tasks は、ブラウザで試合をした結果と同じ形
  const tasks = [
    { suite: 'chars', o: { me: 'yu', cpu: 'gaku' }, r: g(true) },
    { suite: 'chars', o: { me: 'gaku', cpu: 'yu' }, r: g(false) },
    { suite: 'free', o: { skill: 'normal' }, r: g(true) },
    {
      suite: 'surv',
      fn: 'surv',
      o: { skill: 'normal' },
      r: {
        wins: 2,
        skill: 'normal',
        log: [
          { n: 1, won: true, secs: 50, sp: 0 },
          { n: 2, won: true, secs: 50, sp: 1, happen: 'big' },
          { n: 3, won: false, secs: 50, sp: 0 },
        ],
      },
    },
  ];
  const m2 = {
    roster: ['yu', 'gaku'],
    chars: { yu: { name: 'ユウ', type: 'バランス' }, gaku: { name: 'ガク', type: 'パワー' } },
    tower: [],
    happen: [],
    happenName: { big: 'でかボール' },
    skills: ['normal'],
  };
  const cap = capsuleRuns(capsuleMod, GAME_CONFIG.capsule, 20, seeded(3));
  const r = analyze(tasks, m2, { CONFIG: GAME_CONFIG, matchCoins }, cap);
  assert.equal(r.chars.rows.find((x) => x.key === 'yu').me.p, 1);
  assert.equal(r.surv.skills[0].mean, 2);
  assert.equal(r.coins.modes.length, 2);
  const md = toMarkdown(r, {
    when: 'x',
    matches: 6,
    errors: 0,
    minutes: 0.1,
    jobs: 1,
    skills: [{ key: 'normal', sd: 0.1, bias: 0, skip: 0.05, follow: 0.6 }],
  });
  for (const h of ['## 気になる所', '## キャラ', '## サバイバル', '## コインとカプセル']) {
    assert.ok(md.includes(h), h);
  }
  // ギアは、標準のギアとの差が大きく、信頼区間が標準の勝率を含まないときだけ、気になる所に出す
  const gt = [...Array(40)]
    .map((_, i) => ({ suite: 'gear', tag: 'std', cond: 'hard.sunny', o: {}, r: g(i < 20) }))
    .concat(
      [...Array(40)].map((_, i) => ({ suite: 'gear', tag: 'racket.big', cond: 'hard.sunny', o: {}, r: g(i < 36) })),
      [...Array(40)].map((_, i) => ({ suite: 'gear', tag: 'shoes.robo', cond: 'hard.sunny', o: {}, r: g(i < 22) })),
    );
  const rg = analyze(
    gt,
    { ...m2, gearName: { std: '標準', 'racket.big': 'でかラケット', 'shoes.robo': 'ロボジェット' } },
    { CONFIG: GAME_CONFIG, matchCoins },
    null,
  );
  assert.equal(rg.gear.rows[0].key, 'std');
  assert.ok(Math.abs(rg.gear.rows.find((x) => x.key === 'racket.big').lift - 0.4) < 1e-9);
  const gf = rg.flags.filter((f) => f.kind === 'gear');
  assert.equal(gf.length, 1);
  assert.match(gf[0].text, /でかラケット.*強すぎ/);
  assert.ok(
    toMarkdown(rg, {
      when: 'x',
      matches: 120,
      errors: 0,
      minutes: 0.1,
      jobs: 1,
      skills: [{ key: 'normal', sd: 0.1, bias: 0, skip: 0.05, follow: 0.6 }],
    }).includes('## ギア'),
  );
  // トーナメント。カップ・回・腕前ごとに試合をし、自分を相手に選ばない。前の回から勝率が急に下がれば、気になる所に出す
  const cm = {
    ...meta,
    cups: [{ id: 'rookie', name: 'ルーキーカップ', levels: [0, 0.35, 0.7], gear: [0, 0, 1] }],
    rounds: [
      { name: '1回せん', format: 'game1' },
      { name: 'じゅん決勝', format: 'game1' },
      { name: '決勝', format: 'game3' },
    ],
  };
  const TC = buildTasks(['cup'], cm, 0.1, ['normal']);
  assert.equal(TC.length, 3 * 3);
  assert.ok(TC.every((t) => t.fn === 'cup' && t.o.me !== t.o.cpu && t.o.cup === 'rookie'));
  const ct = [0, 1, 2].flatMap((round) =>
    [...Array(40)].map((_, i) => ({
      suite: 'cup',
      o: { cup: 'rookie', round, skill: 'normal' },
      r: g(i < [36, 34, 8][round]),
    })),
  );
  const rc = analyze(ct, { ...m2, ...cm, skills: ['normal'] }, { CONFIG: GAME_CONFIG, matchCoins }, null);
  assert.deepEqual(
    rc.cup.cups[0].rounds.map((r) => [r.level, r.gear, r.skills.normal.won]),
    [
      [0, 0, 36],
      [0.35, 0, 34],
      [0.7, 1, 8],
    ],
  );
  const cf = rc.flags.filter((f) => f.kind === 'cup');
  assert.equal(cf.length, 1);
  assert.match(cf[0].text, /ルーキーカップの決勝で急に難しくなる/);
  const cmd = toMarkdown(rc, {
    when: 'x',
    matches: 120,
    errors: 0,
    minutes: 0.1,
    jobs: 1,
    skills: [{ key: 'normal', sd: 0.1, bias: 0, skip: 0.05, follow: 0.6 }],
  });
  assert.ok(cmd.includes('## トーナメント') && cmd.includes('| ルーキーカップ | 決勝 | 0.7 | ラケット |'));
});

test('へんしんチケット：カプセルのおまけ（js/capsule.js の tk…）', () => {
  const { capsuleInit, capsuleDraw, tkList, tkCount, tkGive, tkUse, tkSplit } = capsuleMod;
  const C = GAME_CONFIG.capsule;
  const T = C.tickets;
  const seeded = (n) => () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  // 存在しないキャラ、0枚、数でない値は消す
  const rec = capsuleInit({ coins: 0, tickets: { 'gold.rin': 2, 'gold.zzz': 1, 'dark.yu': 0, 'giant.gaku': 'x' } });
  assert.deepEqual(rec.tickets, { 'gold.rin': 2 });
  tkGive(rec, 'dark.yu');
  tkGive(rec, 'dark.yu');
  assert.equal(tkCount(rec), 4);
  assert.deepEqual(
    tkList(rec, T.order).map((t) => t.key),
    ['gold.rin', 'dark.yu'],
  );
  assert.ok(tkUse(rec, 'gold.rin') && tkUse(rec, 'gold.rin'));
  assert.equal(tkUse(rec, 'gold.rin'), false);
  assert.equal(rec.tickets['gold.rin'], undefined);
  assert.deepEqual(tkSplit('rampage.mio'), { v: 'rampage', k: 'mio' });
  // くじ。レア度ごとの枚数、へんしんの種類、持っている枚数への加算
  const r2 = capsuleInit({ coins: 0 });
  const rng = seeded(11);
  const by = { 1: [], 2: [], 3: [] };
  for (let i = 0; i < 3000; i++) {
    const before = tkCount(r2);
    const d = capsuleDraw(r2, C, rng);
    if (!d) break;
    by[d.tier].push(d.tickets.length);
    assert.equal(tkCount(r2), before + d.tickets.length);
    for (const key of d.tickets) {
      const { v, k } = tkSplit(key);
      assert.ok(T.kinds[v] && GAME_CONFIG.variants[v]?.me, key);
      assert.ok(k, key);
    }
    if (capsuleMod.capsuleDone(r2, C)) break;
  }
  assert.ok(by[3].length && by[3].every((n) => n >= 1), '★★★には必ず1枚以上付く');
  assert.ok(
    by[1].every((n) => n <= 1),
    '★は1枚まで',
  );
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  assert.ok(Math.abs(avg(by[1]) - T.drop[1][0] / 100) < 0.08, `★の平均 ${avg(by[1])}`);
});

test('ギアの入手：お店、ごほうび、カプセルの特別なギア、NEW の印（js/gears.js・js/capsule.js）', () => {
  const { gearInit, gearGive, gearSeen, gearBuy, gearRewards, gearLeft, gearCount, gearHow, gearIds, GEAR_SLOTS } =
    gearsMod;
  const G = GAME_CONFIG.gear;
  const C = GAME_CONFIG.capsule;
  // 標準のギア以外は、手に入れ方がちょうど1つある
  for (const s of GEAR_SLOTS) {
    for (const id of gearIds(s)) {
      const d = G[s][id];
      const n = ['shop', 'reward', 'capsule'].filter((k) => d[k]).length;
      assert.equal(n, id === 'std' ? 0 : 1, `${s}.${id}`);
      if (d.shop) assert.ok(Number.isInteger(d.shop) && d.shop > 0, `${s}.${id} の値段`);
    }
  }
  assert.equal(gearHow('racket', 'magma'), 'shop');
  assert.equal(gearHow('shoes', 'cosmo'), 'reward');
  assert.equal(gearHow('racket', 'dragon'), 'capsule');
  assert.equal(gearHow('racket', 'std'), 'std');
  // 壊れた保存を直す。NEW の印のうち、存在しないギア、持っていないギア、標準のギア、重複は消す
  const rec = {
    coins: 1000,
    gearOwn: { racket: ['std', 'big'] },
    gearNew: ['racket.big', 'racket.big', 'racket.zzz', 'shoes.spike', 'racket.std', 3],
  };
  gearInit(rec);
  assert.deepEqual(rec.gearNew, ['racket.big']);
  assert.deepEqual(rec.gearOwn.shoes, ['std']);
  assert.ok(gearSeen(rec));
  assert.deepEqual(rec.gearNew, []);
  assert.equal(gearSeen(rec), false);
  // お店。コインが減って手に入り、NEW の印は付かない。持っているギア、売っていないギア、コインが足りないギアは買えない
  assert.ok(gearBuy(rec, 'racket', 'magma'));
  assert.equal(rec.coins, 1000 - G.racket.magma.shop);
  assert.ok(rec.gearOwn.racket.includes('magma'));
  assert.deepEqual(rec.gearNew, []);
  assert.equal(gearBuy(rec, 'racket', 'magma'), false);
  assert.equal(gearBuy(rec, 'racket', 'dragon'), false);
  rec.coins = G.shoes.spike.shop - 1;
  assert.equal(gearBuy(rec, 'shoes', 'spike'), false);
  assert.equal(rec.coins, G.shoes.spike.shop - 1);
  // ごほうび。トロフィーと宇宙コートの分を1回だけもらい、NEW の印が付く
  assert.deepEqual(gearRewards(rec, new Set(['tut', 'combo1'])), ['racket.shield']);
  assert.deepEqual(rec.gearNew, ['racket.shield']);
  assert.deepEqual(gearRewards(rec, new Set(['tut', 'combo1'])), []);
  rec.courts = { space: 1 };
  assert.deepEqual(gearRewards(rec, new Set(['rally30'])), ['shoes.cosmo', 'shoes.robo']);
  gearSeen(rec, ['shoes.cosmo']);
  assert.deepEqual(rec.gearNew, ['racket.shield', 'shoes.robo']);
  // 持っている数。標準のギアは数えない
  const all = GEAR_SLOTS.reduce((n, s) => n + gearIds(s).length - 1, 0);
  assert.deepEqual(gearCount(rec), { own: 5, total: all });
  assert.deepEqual(gearCount(rec, true), { own: all, total: all });
  // カプセルの特別なギア。まだ持っていないものだけが出る
  const left = gearLeft(rec);
  assert.deepEqual(left, ['racket.dragon', 'racket.ice', 'shoes.thunder', 'shoes.pegasus']);
  gearGive(rec, 'racket', 'ice');
  assert.deepEqual(gearLeft(rec), ['racket.dragon', 'shoes.thunder', 'shoes.pegasus']);
  assert.equal(gearGive(rec, 'racket', 'ice'), false);
  // くじのギアが出る割合。4つ目の引数（出せるギア）が空ならギアの抽選をせず、省いたときとくじの結果も同じになる
  const seeded = (n) => () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  const { capsuleInit, capsuleDraw, capsuleDone } = capsuleMod;
  const a = capsuleInit({ coins: 0 });
  const b = capsuleInit({ coins: 0 });
  const ra = seeded(5);
  const rb = seeded(5);
  for (let i = 0; i < 40; i++) {
    const x = capsuleDraw(a, C, ra);
    const y = capsuleDraw(b, C, rb, []);
    assert.equal(x.key, y.key);
    assert.equal(x.gear, null);
  }
  const by = { 1: [0, 0], 2: [0, 0], 3: [0, 0] };
  const rng = seeded(23);
  for (let i = 0; i < 6000; i++) {
    const c = capsuleInit({ coins: 0 });
    const d = capsuleDraw(c, C, rng, ['racket.dragon', 'shoes.thunder']);
    by[d.tier][0]++;
    if (d.gear) {
      by[d.tier][1]++;
      assert.ok(['racket.dragon', 'shoes.thunder'].includes(d.gear));
    }
  }
  for (const t of [1, 2, 3]) {
    assert.ok(Math.abs(by[t][1] / by[t][0] - C.gear[t] / 100) < 0.05, `★${t} ${by[t][1]}/${by[t][0]}`);
  }
  // 全員がレベル5でも、特別なギアが残っていれば終わりにならない
  const done = capsuleInit({ coins: 0 });
  for (let i = 0; i < 5000 && !capsuleDone(done, C); i++) capsuleDraw(done, C, rng);
  assert.ok(capsuleDone(done, C));
  assert.equal(capsuleDone(done, C, ['racket.dragon']), false);
});

test('10回まとめて、スペシャルカプセル、色ちがい（js/capsule.js）', () => {
  const {
    capsuleInit,
    capsuleDraw,
    capsuleMulti,
    capsuleSpecial,
    specialDone,
    skinLeft,
    skinOf,
    skinSet,
    byTier,
    lvOf,
  } = capsuleMod;
  const C = GAME_CONFIG.capsule;
  const M = C.multi;
  const S = C.special;
  const KEYS = Object.keys(CHARACTERS).filter((k) => k !== 'my');
  const seeded = (n) => () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  // 10回まとめて。最後の1回は必ず★minLast 以上で、同じギアは2回出ない
  const rng = seeded(31);
  const last = { 1: 0, 2: 0, 3: 0 };
  let gearN = 0;
  for (let i = 0; i < 400; i++) {
    const rec = capsuleInit({ coins: 0 });
    const out = capsuleMulti(rec, C, rng, ['racket.dragon', 'shoes.thunder']);
    assert.equal(out.length, M.n);
    assert.equal(rec.pulls, M.n);
    assert.ok(out[M.n - 1].tier >= M.minLast, `最後が ★${out[M.n - 1].tier}`);
    last[out[M.n - 1].tier]++;
    const g = out.map((d) => d.gear).filter(Boolean);
    assert.equal(new Set(g).size, g.length);
    gearN += g.length;
    for (const d of out) assert.ok(['new', 'up', 'max'].includes(d.kind));
  }
  assert.equal(last[1], 0);
  assert.ok(last[3] > 0 && last[2] > last[3], '最後の1回の★★★は★★より少ない（rates の割合）');
  assert.ok(gearN > 0);
  // スタンプがたまっていても、最後の1回で★★以上の新しいキャラが残っていなければ、スタンプは次に残す
  const p = capsuleInit({
    coins: 0,
    owned: KEYS.filter((k) => CHARACTERS[k].rarity >= 2 || ['yu', 'gaku', 'haru', 'rin'].includes(k)),
    stamps: C.stamp.need,
  });
  const pd = capsuleDraw(p, C, seeded(3), [], 2);
  assert.ok(pd.tier >= 2 && pd.pity === false && p.stamps === C.stamp.need);
  const pd2 = capsuleDraw(p, C, seeded(3));
  assert.ok(pd2.pity && pd2.kind === 'new' && p.stamps === 0);
  // スペシャルカプセル。必ず★★★が出る。持っていない★★★が先で、そろったあとはレベルが上がる。スタンプは変わらない
  const sp = capsuleInit({ coins: 0, stamps: 3 });
  const top = byTier(S.tier);
  const got = new Set();
  const r2 = seeded(9);
  for (let i = 0; i < top.length; i++) {
    const d = capsuleSpecial(sp, C, r2);
    assert.equal(d.kind, 'new');
    assert.ok(d.special && d.tier === S.tier);
    got.add(d.key);
  }
  assert.deepEqual([...got].sort(), top.slice().sort());
  assert.equal(sp.stamps, 3);
  const d4 = capsuleSpecial(sp, C, r2);
  assert.ok(d4.kind === 'up' && d4.lv === 2);
  // 色ちがい。毎回1つ、持っていないものが出る。全部そろうと null になる
  assert.equal(skinLeft(capsuleInit({}), C).length, S.skins.length * KEYS.length);
  assert.equal(sp.skins.length, top.length + 1);
  for (let i = 0; i < 40; i++) capsuleSpecial(sp, C, r2);
  assert.equal(new Set(sp.skins).size, sp.skins.length);
  assert.equal(sp.skins.length, S.skins.length * KEYS.length);
  assert.deepEqual(skinLeft(sp, C), []);
  const d5 = capsuleSpecial(sp, C, r2);
  assert.equal(d5.skin, null);
  assert.ok(d5.tickets.length >= 1, '★★★のおまけ（チケット1枚以上）');
  // ★★★が全員最大のレベルで、色ちがいもそろえば終わり
  for (const k of top) sp.lv[k] = C.lv.max;
  assert.ok(specialDone(sp, C));
  assert.equal(specialDone(capsuleInit({}), C), false);
  // 使う色は、持っている色だけ選べる。壊れた保存は直す
  const sk = capsuleInit({
    skins: ['gold.rin', 'gold.zzz', 'dark.rin', 'gold.rin', 7],
    skinOn: { rin: 'dark', yu: 'gold' },
  });
  assert.deepEqual(sk.skins, ['gold.rin', 'dark.rin']);
  assert.deepEqual(sk.skinOn, { rin: 'dark' });
  assert.equal(skinOf(sk, 'rin'), 'dark');
  assert.equal(skinOf(sk, 'yu'), null);
  skinSet(sk, 'yu', 'gold');
  assert.equal(skinOf(sk, 'yu'), null);
  skinSet(sk, 'rin', 'gold');
  assert.equal(skinOf(sk, 'rin'), 'gold');
  skinSet(sk, 'rin', null);
  assert.equal(skinOf(sk, 'rin'), null);
  assert.ok(lvOf(sk, 'yu') === 1);
});

test('CPU のギア（js/gears.js の cpuGear、CONFIG.gear.cpuFav）', () => {
  const { cpuGear } = gearsMod;
  const G = GAME_CONFIG.gear;
  // CPU に似合うギアは、存在するものだけ。ジャストにだけ効くギアは CPU には意味がないので持たせない。効果のない見た目だけのギアは持たせてよい
  const justOnly = (d) => {
    const ks = Object.keys(d.fx || {});
    return (
      ks.length > 0 &&
      ks.every((k) => ['justAdd', 'rhythm', 'rhythmMax', 'offJustT', 'miracleWin', 'hardWin'].includes(k))
    );
  };
  for (const [k, [r, sh]] of Object.entries(G.cpuFav)) {
    assert.ok(G.racket[r] && r !== 'std' && !justOnly(G.racket[r]), `${k} のラケット ${r}`);
    if (sh !== null) assert.ok(G.shoes[sh] && sh !== 'std', `${k} のくつ ${sh}`);
  }
  // slots が 0 ならなし、1 ならラケット、2 ならラケットとくつ。くつが null のキャラはラケットだけ
  assert.equal(cpuGear('gaku', 0), null);
  assert.deepEqual(cpuGear('gaku', 1), { racket: G.cpuFav.gaku[0], shoes: 'std' });
  assert.deepEqual(cpuGear('gaku', 2), { racket: G.cpuFav.gaku[0], shoes: G.cpuFav.gaku[1] });
  assert.deepEqual(cpuGear('ghost', 2), { racket: G.cpuFav.ghost[0], shoes: G.cpuFav.ghost[1] || 'std' });
  // 標準以外のくつは、足元の粒（step の種類と色）を持つ
  const KINDS = ['dirt', 'wind', 'boing', 'star', 'jet', 'spark', 'feather'];
  for (const [id, d] of Object.entries(G.shoes)) {
    if (id !== 'std') {
      assert.ok(d.step && KINDS.includes(d.step.kind) && Number.isFinite(d.step.c), `${id} の足元の粒`);
    }
  }
  assert.equal(cpuGear('nobody', 2), null);
  // サバイバルの相手は、ラケットのあとで、くつも着ける
  assert.ok(GAME_CONFIG.survival.gear.racket < GAME_CONFIG.survival.gear.shoes);
});

test('マイせんしゅ（js/mychar.js）：強さの分け方、壊れた保存、キャラの形、監査の組み合わせ', () => {
  const { MY, myDefault, myClean, myChar, myType, myRange, mySum, myCanUp, myChoices, MY_NAMES, MY_LOOK, MY_SLOTS } =
    myMod;
  const T = GAME_CONFIG.my.total;
  const d = myDefault();
  assert.equal(mySum(d.stats), T);
  assert.deepEqual(myClean(d, T), d);
  assert.deepEqual(myClean(null, T), d);
  // 強さは1つ 2〜5、カーブだけ 3〜5。外れた値は範囲に収め、合計を超えたら初期値に戻す
  assert.deepEqual(myRange('power'), [2, 5]);
  assert.deepEqual(myRange('curve'), [3, 5]);
  assert.deepEqual(myClean({ stats: { power: 0, speed: 9, tech: 2, curve: 1, reach: 2 } }, T).stats, {
    power: 2,
    speed: 5,
    tech: 2,
    curve: 3,
    reach: 2,
  });
  assert.deepEqual(myClean({ stats: { power: 5, speed: 5, tech: 5, curve: 5, reach: 5 } }, T).stats, d.stats);
  // 壊れた保存（存在しないキャラ、自分自身、部品、言葉）は、初期値に戻す
  const bad = myClean(
    { from: MY, cv: 'nobody', look: { hair: '#123456', hairStyle: 'xx', height: 2 }, name: [99, -1] },
    T,
  );
  assert.equal(bad.from, 'yu');
  assert.equal(bad.cv, 'yu');
  assert.deepEqual(bad.look, d.look);
  assert.deepEqual(bad.name, [0, 0]);
  // 存在しないパーツは「なし」にする。髪型・服・ぼうしで保存した古い形の見た目は、近い体とパーツに移す
  assert.deepEqual(
    myClean(
      { look: { body: 'fox', head: 'crown', face: 'xx', back: 'jet', hip: 'tail', accent: '#e23b3b', height: 1.06 } },
      T,
    ).look,
    { body: 'fox', head: 'crown', face: 'none', back: 'jet', hip: 'tail', accent: '#e23b3b', height: 1.06 },
  );
  assert.deepEqual(
    myClean(
      {
        look: {
          hairStyle: 'ponytail',
          bottom: 'pants',
          hat: 'headphones',
          accent: '#7b5cff',
          height: 0.94,
          build: 1.15,
        },
      },
      T,
    ).look,
    { body: 'girl', head: 'phones', face: 'none', back: 'none', hip: 'none', accent: '#7b5cff', height: 0.94 },
  );
  assert.equal(myClean({ look: { hairStyle: 'spiky', bottom: 'skirt', hat: 'cap' } }, T).look.body, 'girl');
  assert.equal(myClean({ look: { hairStyle: 'spiky', hat: 'cap' } }, T).look.head, 'cap');
  // 「＋」は、残りのポイントがないときと、上限のときは押せない
  assert.equal(myCanUp(d.stats, 'power', T), false);
  const s14 = { power: 5, speed: 2, tech: 2, curve: 3, reach: 2 };
  assert.equal(myCanUp(s14, 'power', T), false);
  assert.equal(myCanUp(s14, 'speed', T), true);
  // タイプは最も大きい強さで決める。カーブは 1 引いて比べる。どれも 3 以下か、同じ値が3つ以上ならバランス
  assert.equal(myType(d.stats), 'バランス');
  assert.equal(myType({ power: 5, speed: 2, tech: 3, curve: 3, reach: 2 }), 'パワー');
  assert.equal(myType({ power: 2, speed: 2, tech: 3, curve: 5, reach: 3 }), 'トリッキー');
  assert.equal(myType({ power: 2, speed: 4, tech: 4, curve: 3, reach: 2 }), 'スピード');
  // 必殺ショットは from、声と登場は cv、名前は言葉の組み合わせで決まる
  const c = myChar(
    { ...d, from: 'gaku', cv: 'rin', name: [1, 2], look: { ...d.look, body: 'bear', head: 'cap', back: 'wings' } },
    T,
  );
  assert.equal(c.special.name, CHARACTERS.gaku.special.name);
  assert.notEqual(c.special, CHARACTERS.gaku.special);
  assert.equal(c.from, 'gaku');
  assert.equal(c.cv, 'rin');
  assert.equal(c.entrance, CHARACTERS.rin.entrance);
  assert.equal(c.name, MY_NAMES.a[1] + MY_NAMES.b[2]);
  assert.deepEqual(c.nameParts, [MY_NAMES.a[1], MY_NAMES.b[2]]);
  // skin などの色は、体のモデルが読めないときに作る体で使う
  assert.ok(c.custom && c.rarity === 0 && typeof c.skin === 'number' && typeof c.racket === 'number');
  assert.equal(c.modelId, 'char.my_bear');
  assert.equal(c.myBody, 'bear');
  assert.deepEqual(c.myParts, { head: 'cap', face: 'none', back: 'wings', hip: 'none' });
  // 体とパーツはマニフェストにあり、選んだときだけ読む（"load": "select"）。パーツには置き方の設定（CONFIG.my.parts）がある
  for (const [b] of MY_LOOK.body) {
    const a = MANIFEST.assets.find((x) => x.id === `char.my_${b}`);
    assert.ok(a && a.load === 'select', b);
    assert.ok(GAME_CONFIG.my.bodies[b], b);
  }
  for (const k of MY_SLOTS) {
    for (const [p] of MY_LOOK[k].slice(1)) {
      const a = MANIFEST.assets.find((x) => x.id === `prop.my_${p}`);
      assert.ok(a && a.load === 'select', p);
      assert.equal(GAME_CONFIG.my.parts[p]?.slot, k, p);
    }
  }
  // 選べるのは、最初の4人と持っているキャラ。マイせんしゅ自身は入らない
  assert.deepEqual(myChoices([], false), START);
  assert.ok(myChoices(['king'], false).includes('king'));
  assert.ok(!myChoices([], true).includes(MY));
  // 監査（--suite my）で試す組み合わせは、どれも強さの決まりを守る
  for (const b of MY_BUILDS) {
    assert.equal(mySum(b.stats), T, b.key);
    assert.deepEqual(myClean(myDef(b), T).stats, b.stats, b.key);
  }
  // 監査の試合の数、集計、気になる所
  const meta = { roster: ['yu', 'gaku', 'haru'], start: ['yu', 'gaku'], skills: ['normal'] };
  const TM = buildTasks(['my'], meta, 0.5, ['normal']);
  assert.equal(TM.filter((t) => t.tag !== 'base').length, MY_BUILDS.length * 3 * 3);
  assert.equal(TM.filter((t) => t.tag === 'base').length, 2 * 2 * 3);
  assert.ok(TM.filter((t) => t.tag !== 'base').every((t) => t.o.me === MY && t.o.my.stats));
  assert.ok(TM.filter((t) => t.tag === 'base').every((t) => t.o.me !== t.o.cpu && !t.o.my));
  const g = (won) => ({
    won,
    done: true,
    secs: 60,
    rally: 6,
    maxRally: 10,
    just: 4,
    mySpecials: 1,
    cpuSpecials: 0,
    miracles: 0,
    happen: null,
  });
  const run = (tag, n, w) => [...Array(n)].map((_, i) => ({ suite: 'my', tag, o: {}, r: g(i < w) }));
  const rm = analyze(
    [...run('base', 80, 56), ...run('bal', 80, 58), ...run('t5s3', 80, 76)],
    { roster: [], chars: {}, tower: [], happen: [], skills: ['normal'] },
    { CONFIG: GAME_CONFIG, matchCoins },
    null,
  );
  assert.equal(rm.my.rows.length, 2);
  const mf = rm.flags.filter((f) => f.kind === 'my');
  assert.equal(mf.length, 1);
  assert.match(mf[0].text, /テクニック5・スピード3.*強すぎ/);
  assert.ok(
    toMarkdown(rm, {
      when: 'x',
      matches: 240,
      errors: 0,
      minutes: 0.1,
      jobs: 1,
      skills: [{ key: 'normal', sd: 0.1, bias: 0, skip: 0.05, follow: 0.6 }],
    }).includes('## マイせんしゅ'),
  );
});

test('index.html と CSS：js と css のファイルがすべて書いてあり、?v= がそろっている', () => {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const versions = new Set([...html.matchAll(/\?v=([0-9a-z]+)/g)].map((m) => m[1]));
  assert.equal(versions.size, 1, `?v= が ${[...versions].join('・')}`);
  const [v] = versions;

  const modules = fs
    .readdirSync(path.join(root, 'js'), { recursive: true })
    .filter((f) => f.endsWith('.js'))
    .map((f) => `./js/${f.split(path.sep).join('/')}`);
  for (const m of modules) assert.equal(map[m], `${m}?v=${v}`, `${m} が importmap にない`);
  for (const m of Object.keys(map).filter((k) => k.startsWith('./js/'))) {
    assert.ok(modules.includes(m), `importmap の ${m} はもうないファイル`);
  }

  // CSS のファイルを読む <link> と、CSS から読むファイル（フォント）。?v= のない URL も、ちがう ?v= もここで落ちる
  const sheets = fs.readdirSync(path.join(root, 'css')).filter((f) => f.endsWith('.css'));
  const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links.toSorted(), sheets.map((f) => `css/${f}?v=${v}`).toSorted(), 'CSS の <link>');
  // 引用符の中をまとめて読む。data: の SVG の中にも url(…) があるので、途中から拾わないようにする
  const urls = sheets.flatMap((f) =>
    [...fs.readFileSync(path.join(root, 'css', f), 'utf8').matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')]*))\s*\)/g)]
      .map((m) => m[1] ?? m[2] ?? m[3])
      .filter((u) => !u.startsWith('data:'))
      .map((u) => ({ f, u })),
  );
  assert.ok(urls.length > 0, 'CSS にフォントの URL がない');
  for (const { f, u } of urls) {
    const [file, query] = u.split('?');
    assert.equal(query, `v=${v}`, `css/${f} の ${file} の ?v= が index.html とちがう`);
    assert.ok(fs.existsSync(path.join(root, 'css', file)), `css/${f} の ${file} がない`);
  }
});

test('動きスタジオの足すべりの表（shots --preset studio）：基準の 2cm を超えた場面を出す', () => {
  const m = (median, steps = 4) => ({ steps, median, p90: median, max: median, sink: 0 });
  const res = {
    yu: { wait: { before: m(2.4), after: m(0) }, cut: { before: m(66), after: m(2.5) } },
    rex: { fwd: { before: m(50), after: m(1.9) }, air: { before: m(0, 0), after: m(9, 0) } },
  };
  const sum = studioSummary(res);
  assert.equal(sum.rows.length, 4);
  assert.deepEqual(
    sum.over.map((r) => `${r.key}/${r.scn}`),
    ['yu/cut'],
    '接地がない場面は数えない',
  );
  assert.equal(sum.worst, 2.5, '中央値の最大も、接地がある場面だけで求める');
  const md = studioMarkdown(sum);
  assert.match(md, /基準を超えた場面 1件/);
  assert.match(md, /\| yu \| cut \| 4 \| 66 → \*\*2.5\*\* \|/);
  assert.equal(studioSummary({ yu: { wait: { before: m(1), after: m(0.5) } } }).over.length, 0);
});
