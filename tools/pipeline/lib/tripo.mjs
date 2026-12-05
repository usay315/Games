// Tripo API（apiv3：https://openapi.tripo3d.ai）で 3D モデルを作る・骨を入れる・動きをつける
// ・仕様の出どころ：公式 Python SDK tripo3d 1.0.1（PyPI）の client.py / models.py（2026-12 時点）
// ・API のクレジットは Tripo Studio（Web の画面）の月額クレジットとは別。API 用に買う必要がある
// ・同じ素材で2回お金を使わないよう、送った仕事（task）は assets/_raw/tripo-tasks.json に記録し、あれば使い回す
import path from 'node:path';
import fs from 'node:fs';
import { abs, rel, log, secret, readJSON, writeJSON, download, exists, loadManifest, findAsset, ensureDir } from './util.mjs';

const BASE = process.env.TRIPO_BASE_URL || 'https://openapi.tripo3d.ai';
const TASKS = abs('assets/_raw/tripo-tasks.json');
const TERMINAL = new Set(['success', 'failed', 'cancelled', 'banned', 'expired']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function key() {
  const k = secret('TRIPO_API_KEY');
  if (!k) throw new Error('TRIPO_API_KEY がない。.env.local に TRIPO_API_KEY=tsk_… と書くか、環境変数で渡す（クラウドの作業環境ではネットワークの秘密として登録）');
  return k;
}

async function api(method, p, body) {
  const r = await fetch(BASE + p, {
    method,
    headers: { Authorization: `Bearer ${key()}`, Accept: 'application/json', ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const text = await r.text();
  let j; try { j = text ? JSON.parse(text) : {}; } catch { throw new Error(`Tripo ${method} ${p}: HTTP ${r.status} ${text.slice(0, 200)}`); }
  if (!r.ok || (j.code !== undefined && j.code !== 0)) throw new Error(`Tripo ${method} ${p}: HTTP ${r.status} code=${j.code} ${j.message || ''} ${j.suggestion || ''}`);
  return 'data' in j ? j.data : j;
}

export const balance = () => api('GET', '/v3/account/balance');
export const getTask = (id) => api('GET', `/v3/tasks/${id}`);

export async function upload(file) {
  const fd = new FormData();
  fd.append('file', await fs.openAsBlob(abs(file)), path.basename(file));
  const d = await api('POST', '/v3/files', fd);
  if (!d.file_token) throw new Error('アップロードの返事に file_token がない');
  return d.file_token;
}

export async function submit(route, payload) {
  const d = await api('POST', route, payload);
  if (!d.task_id) throw new Error(`task_id が返ってこない：${JSON.stringify(d).slice(0, 200)}`);
  return d.task_id;
}

export async function wait(taskId, { timeout = 30 * 60e3 } = {}) {
  const t0 = Date.now();
  let iv = 2000;
  for (;;) {
    const t = await getTask(taskId);
    if (TERMINAL.has(String(t.status).toLowerCase())) {
      if (t.status !== 'success') throw new Error(`Tripo の仕事 ${taskId} が ${t.status}：${t.error_code || ''} ${t.error_msg || ''}`);
      return t;
    }
    process.stdout.write(`\r  ${taskId} ${t.status} ${t.progress ?? 0}%   `);
    if (Date.now() - t0 > timeout) throw new Error(`Tripo の仕事 ${taskId} が時間切れ`);
    await sleep(iv); iv = Math.min(iv * 1.5, 15000);
  }
}
const modelUrl = (t) => t.output?.model_url || t.output?.pbr_model || t.output?.model || t.output?.base_model;

// ---------- マニフェストの素材から、送る中身を作る ----------
export function buildPayload(m, a) {
  const T = { ...(m.tripo || {}), ...(a.source.tripo || {}) };
  const s = m.style || {};
  const common = {
    model: T.model_version || 'v3.1-20260211',
    texture: true,
    pbr: T.pbr !== false,
    texture_quality: T.texture_quality || 'standard',
    ...(T.face_limit ? { face_limit: T.face_limit } : {}),
    ...(T.smart_low_poly ? { smart_low_poly: true } : {}),
    ...(T.quad ? { quad: true } : {}),
    ...(T.extra || {}),
  };
  const isChar = a.contract === 'character';
  if (T.mode === 'text') {
    return { route: '/v3/generation/text-to-model', payload: {
      prompt: T.prompt + (isChar ? s.characterSuffix || '' : '') + (s.suffix || ''),
      ...(s.negative ? { negative_prompt: s.negative } : {}), ...common } };
  }
  if (T.mode === 'image') return { route: '/v3/generation/image-to-model', payload: { input: `@file:${T.image}`, ...common } };
  if (T.mode === 'multiview') return { route: '/v3/generation/multiview-to-model', payload: { inputs: T.images.map((x) => (x ? `@file:${x}` : null)), ...common } };
  throw new Error(`${a.id}: source.tripo.mode は text / image / multiview のどれか`);
}

// 画面（Tripo Studio）で手で作るとき用：貼りつける文と設定
export function studioSheet(m, a) {
  const { payload } = buildPayload(m, a);
  return [
    `■ ${a.id}（${a.note || ''}）`,
    payload.prompt ? `プロンプト：\n${payload.prompt}` : `画像：${a.source.tripo.image || a.source.tripo.images}`,
    payload.negative_prompt ? `ネガティブ：${payload.negative_prompt}` : '',
    `設定：モデル ${payload.model} / 面の上限 ${payload.face_limit || 'なし'} / 低ポリ ${payload.smart_low_poly ? 'ON' : 'OFF'} / PBR ${payload.pbr ? 'ON' : 'OFF'}`,
    a.source.tripo.rig ? `骨入れ：${JSON.stringify(m.tripo.rig)}（Mixamo 形式）。動き：${(m.tripo.animations || []).join(', ')}` : '',
    `ダウンロード：GLB を assets/_inbox/${a.id}.glb に置く（または ${a.raw}）`,
  ].filter(Boolean).join('\n');
}

async function resolveFiles(payload) {
  const fix = async (v) => (typeof v === 'string' && v.startsWith('@file:') ? upload(v.slice(6)) : v);
  if (payload.input) payload.input = await fix(payload.input);
  if (payload.inputs) payload.inputs = await Promise.all(payload.inputs.map(fix));
  return payload;
}

// 1つの素材を最後まで：生成 →（骨入れ → 動き）→ ダウンロード（raw へ）
export async function generateAsset(m, a, { dryRun = false, force = false } = {}) {
  const tasks = await readJSON(TASKS, {});
  const rec = tasks[a.id] || {};
  const T = a.source.tripo || {};
  const plan = [];
  const { route, payload } = buildPayload(m, a);
  plan.push({ step: 'generate', route, payload });
  if (T.rig) plan.push({ step: 'rig', route: '/v3/animations/rig', payload: { input: '<generate の task_id>', ...m.tripo.rig } });
  if (T.animate) plan.push({ step: 'animate', route: '/v3/animations/retarget', payload: { input: '<rig の task_id>', animations: (T.animations || m.tripo.animations || []).slice(0, 5) } });
  if (dryRun) { log.info(`[dry-run] ${a.id}`); for (const p of plan) log.info(`  ${p.step}: POST ${BASE}${p.route}\n  ${JSON.stringify(p.payload)}`); return { dryRun: true, plan }; }

  const save = async () => { tasks[a.id] = rec; await writeJSON(TASKS, tasks); };
  const run = async (name, rt, body) => {
    if (rec[name] && !force) { log.info(`  ${name}：前の仕事を使う ${rec[name]}`); return rec[name]; }
    rec[name] = await submit(rt, await resolveFiles(structuredClone(body)));
    rec[`${name}_at`] = new Date().toISOString();
    await save();
    log.step(`${a.id} ${name} を送った（${rec[name]}）`);
    return rec[name];
  };
  const gen = await run('generate', route, payload);
  let last = await wait(gen);
  rec.generate_credits = last.credits_consumed; await save();
  let finalId = gen;
  if (T.rig) {
    const rig = await run('rig', '/v3/animations/rig', { input: gen, ...m.tripo.rig });
    last = await wait(rig); finalId = rig;
  }
  if (T.animate) {
    const anim = await run('animate', '/v3/animations/retarget', { input: finalId, animations: (T.animations || m.tripo.animations || []).slice(0, 5) });
    last = await wait(anim); finalId = anim;
  }
  const url = modelUrl(last);
  if (!url) throw new Error(`${a.id}: 出力に model_url がない ${JSON.stringify(last.output).slice(0, 200)}`);
  await ensureDir(path.dirname(abs(a.raw)));
  await download(url, abs(a.raw));
  if (last.output?.rendered_image_url || last.output?.rendered_image) await download(last.output.rendered_image_url || last.output.rendered_image, abs(a.raw.replace(/\.glb$/, '_preview.webp'))).catch(() => {});
  rec.final = finalId; rec.downloaded_at = new Date().toISOString(); await save();
  log.ok(`\n${a.id} → ${a.raw}`);
  return { raw: a.raw, tasks: rec };
}

export async function cli(args) {
  const [, sub, id] = args._;
  if (sub === 'balance') { const b = await balance(); log.info(JSON.stringify(b)); return b; }
  if (sub === 'status') { const t = await getTask(id); log.info(JSON.stringify(t, null, 2)); return t; }
  if (sub === 'download') { const t = await getTask(id); const u = modelUrl(t); await download(u, abs(args._[3] || `assets/_inbox/${id}.glb`)); return; }
  const m = await loadManifest();
  if (sub === 'sheet') {
    // Studio で手で作るときの「貼りつけ用シート」（全部、または指定の素材）
    const ids = args._.slice(2);
    const list = m.assets.filter((a) => a.source?.tripo && (!ids.length || ids.includes(a.id)));
    const out = list.map((a) => studioSheet(m, a)).join('\n\n');
    if (args.out) { fs.writeFileSync(abs(args.out), out + '\n'); log.ok(`→ ${args.out}`); } else log.info(out);
    return out;
  }
  if (sub === 'gen') {
    const a = findAsset(m, id);
    if (!a.source?.tripo) throw new Error(`${id} には source.tripo がない`);
    return generateAsset(m, a, { dryRun: !!args['dry-run'], force: !!args.force });
  }
  throw new Error('使い方：pipe tripo balance | gen <素材id> [--dry-run] | sheet [素材id…] [--out file] | status <task_id> | download <task_id> [dest]');
}
