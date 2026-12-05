// パイプラインの自動テスト：node --test tools/pipeline/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Document } from '@gltf-transform/core';
import { getIO, optimize, inspect } from '../lib/glb.mjs';
import { validateFile, MIXAMO_CORE, boneCore } from '../lib/validate.mjs';
import { buildPayload } from '../lib/tripo.mjs';
import { sfxRequest, musicRequest, post as audioPost, levels } from '../lib/audio.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pipe-test-'));

// 箱（幅1・高さ1・奥1、中心が原点）を作る
function boxDoc(doc, name = 'box', scale = 1) {
  const p = [], idx = [];
  const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  for (const q of v) p.push(...q.map((x) => x * 0.5 * scale));
  for (const f of [[0, 1, 2, 0, 2, 3], [4, 6, 5, 4, 7, 6], [0, 4, 5, 0, 5, 1], [3, 2, 6, 3, 6, 7], [1, 5, 6, 1, 6, 2], [0, 3, 7, 0, 7, 4]]) idx.push(...f);
  const buf = doc.getRoot().listBuffers()[0] || doc.createBuffer();
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(p)).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(idx)).setBuffer(buf))
    .setMaterial(doc.createMaterial('mat').setRoughnessFactor(0.2).setMetallicFactor(0.9));
  return doc.createMesh(name).addPrimitive(prim);
}

// Mixamo 形式の骨と動き（Idle・Run）を持つ、正面 +Z の人形
async function riggedFixture(file, { flip = false } = {}) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('s');
  const pos = {
    Hips: [0, 1, 0], Spine: [0, 1.1, 0], Spine1: [0, 1.2, 0], Spine2: [0, 1.3, 0], Neck: [0, 1.5, 0], Head: [0, 1.6, 0],
    LeftShoulder: [0.1, 1.45, 0], LeftArm: [0.2, 1.45, 0], LeftForeArm: [0.45, 1.45, 0], LeftHand: [0.7, 1.45, 0],
    RightShoulder: [-0.1, 1.45, 0], RightArm: [-0.2, 1.45, 0], RightForeArm: [-0.45, 1.45, 0], RightHand: [-0.7, 1.45, 0],
    LeftUpLeg: [0.1, 0.95, 0], LeftLeg: [0.1, 0.5, 0], LeftFoot: [0.1, 0.08, 0], RightUpLeg: [-0.1, 0.95, 0], RightLeg: [-0.1, 0.5, 0], RightFoot: [-0.1, 0.08, 0],
  };
  const sgn = flip ? -1 : 1;
  const joints = {};
  for (const [n, p] of Object.entries(pos)) joints[n] = doc.createNode(`mixamorig:${n}`).setTranslation([p[0] * sgn, p[1], p[2]]);
  const root = doc.createNode('Armature');
  for (const j of Object.values(joints)) root.addChild(j); // 平らな階層で十分（位置の検査用）
  const skin = doc.createSkin('skin');
  for (const j of Object.values(joints)) skin.addJoint(j);
  const body = doc.createNode('body').setMesh(boxDoc(doc, 'body', 1)).setTranslation([0, 0.9, 0]).setScale([0.5, 1.8, 0.3]);
  scene.addChild(root).addChild(body);
  for (const name of ['Idle', 'Run']) {
    const buf = doc.getRoot().listBuffers()[0];
    const s = doc.createAnimationSampler().setInput(doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 1])).setBuffer(buf))
      .setOutput(doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 1, 0, 0, 1.05, 0])).setBuffer(buf));
    const c = doc.createAnimationChannel().setTargetNode(joints.Hips).setTargetPath('translation').setSampler(s);
    doc.createAnimation(name).addSampler(s).addChannel(c);
  }
  await (await getIO()).write(file, doc);
}

test('骨の名前の頭（mixamorig: など）を無視して比べる', () => {
  assert.equal(boneCore('mixamorig:Hips'), 'Hips');
  assert.equal(boneCore('mixamorig_LeftArm'), 'LeftArm');
  assert.equal(boneCore('mixamorig1:Head'), 'Head');
  assert.equal(boneCore('Spine2'), 'Spine2');
});

test('optimize：高さ・足元・まん中をそろえ、テカリを抑え、圧縮する', async () => {
  const doc = new Document(); doc.createBuffer();
  const n = doc.createNode('n').setMesh(boxDoc(doc, 'b', 3)).setTranslation([5, 7, -2]);
  doc.createScene('s').addChild(n);
  const raw = path.join(tmp, 'box.glb'), out = path.join(tmp, 'box_opt.glb');
  await (await getIO()).write(raw, doc);
  const r = await optimize(raw, out, { height: 2.2, roughMin: 0.6, metalMax: 0.2, compress: 'draco' });
  const st = await inspect(out);
  assert.ok(Math.abs(st.bounds.size[1] - 2.2) < 1e-3, `高さ ${st.bounds.size[1]}`);
  assert.ok(Math.abs(st.bounds.min[1]) < 1e-4, `足元 ${st.bounds.min[1]}`);
  assert.ok(Math.abs(st.bounds.min[0] + st.bounds.max[0]) < 1e-3, 'x のまん中');
  assert.ok(st.extensions.includes('KHR_draco_mesh_compression'));
  assert.ok(st.materials[0].rough >= 0.6 - 1e-6 && st.materials[0].metal <= 0.2 + 1e-6);
  assert.ok(r.steps.some((s) => s.startsWith('normalize')));
});

test('validate：骨・動き・正面の向き・高さを判定する', async () => {
  const good = path.join(tmp, 'rig.glb'), bad = path.join(tmp, 'rig_flip.glb');
  await riggedFixture(good); await riggedFixture(bad, { flip: true });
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
  assert.equal(MIXAMO_CORE.length, 20);
});

test('tripo：プロンプトに絵柄の一文を付ける（キャラはキャラ用も）', () => {
  const m = { style: { suffix: ', STYLE', negative: 'NEG', characterSuffix: ', TPOSE' }, tripo: { model_version: 'v3.1-20260211', pbr: true, smart_low_poly: true } };
  const prop = buildPayload(m, { id: 'p', contract: 'prop', source: { tripo: { mode: 'text', prompt: 'a chair', face_limit: 5000 } } });
  assert.equal(prop.route, '/v3/generation/text-to-model');
  assert.equal(prop.payload.prompt, 'a chair, STYLE');
  assert.equal(prop.payload.negative_prompt, 'NEG');
  assert.equal(prop.payload.face_limit, 5000);
  assert.equal(prop.payload.model, 'v3.1-20260211');
  const ch = buildPayload(m, { id: 'c', contract: 'character', source: { tripo: { mode: 'text', prompt: 'a kid' } } });
  assert.equal(ch.payload.prompt, 'a kid, TPOSE, STYLE');
  const img = buildPayload(m, { id: 'i', contract: 'character', source: { tripo: { mode: 'image', image: 'x.png', model_version: 'P2-20260801' } } });
  assert.equal(img.route, '/v3/generation/image-to-model');
  assert.equal(img.payload.input, '@file:x.png');
  assert.equal(img.payload.model, 'P2-20260801');
});

test('elevenlabs：送る中身（効果音・BGM）', () => {
  const m = { elevenlabs: { sfx_model: 'eleven_text_to_sound_v2', music_model: 'music_v1', output_format: 'mp3_44100_128' } };
  const s = sfxRequest(m, { text: 'pop', duration: 0.5, loop: true });
  assert.equal(s.path, '/v1/sound-generation');
  assert.deepEqual(s.body, { text: 'pop', duration_seconds: 0.5, prompt_influence: 0.5, loop: true, model_id: 'eleven_text_to_sound_v2' });
  const b = musicRequest(m, { prompt: 'happy', length_ms: 30000 });
  assert.equal(b.path, '/v1/music');
  assert.deepEqual(b.body, { prompt: 'happy', music_length_ms: 30000, force_instrumental: true, model_id: 'music_v1' });
});

test('audio post：前後の無音を切り、ピークをそろえる', () => {
  const src = path.join(tmp, 'tone.wav'), out = path.join(tmp, 'tone.mp3');
  // 0.3秒の無音 → 0.5秒の小さい音 → 0.3秒の無音
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=0.3', '-f', 'lavfi', '-i', 'sine=f=440:d=0.5', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=0.3',
    '-filter_complex', '[1]volume=-20dB[t];[0][t][2]concat=n=3:v=0:a=1', src]);
  return audioPost(src, out, { trim: true, peak: -1, mono: true }).then((r) => {
    assert.ok(r.duration < 0.65 && r.duration > 0.45, `長さ ${r.duration}`);
    assert.ok(Math.abs(levels(out).max - -1) < 1.0, `ピーク ${levels(out).max}`);
  });
});

test('browser：にせの生成サイトを操作し、ダウンロードを「素材id」の名前で受け取る', async (t) => {
  const { startServer } = await import('../lib/server.mjs');
  const { run } = await import('../lib/browser.mjs');
  const { abs } = await import('../lib/util.mjs');
  const { server, url } = await startServer();
  process.env.FAKE_STUDIO_URL = `${url}/tools/pipeline/test/fixtures/fake-studio.html`;
  process.env.PIPE_HOME = path.join(tmp, 'home');
  const dest = abs('assets/_inbox/tree.tall.glb');
  try {
    let done;
    try { done = await run('fake-studio', ['tree.tall'], { noBuild: true }); }
    catch (e) { if (/Executable doesn't exist|browserType.launch/.test(e.message)) return t.skip('ブラウザがない'); throw e; }
    assert.deepEqual(done, ['tree.tall']);
    assert.ok(fs.existsSync(dest), 'assets/_inbox/tree.tall.glb ができる');
    assert.deepEqual(fs.readFileSync(dest), fs.readFileSync(new URL('./fixtures/box.glb', import.meta.url)));
  } finally { fs.rmSync(dest, { force: true }); server.close(); }
});
