// Tripo API（apiv3：https://openapi.tripo3d.ai）で 3D モデルを作る・骨を入れる・動きをつける
// ・仕様の出どころ：公式 Python SDK tripo3d 1.0.1（PyPI）の client.py / models.py（2026-12 時点）
// ・API のクレジットは Tripo Studio（Web の画面）の月額クレジットとは別。API 用に買う必要がある
// ・同じ素材で2回お金を使わないよう、送った仕事（task）は assets/_raw/tripo-tasks.json に記録し、あれば使い回す
// ・使いすぎ防止：1回の実行で使ってよい量に上限がある（manifest の tripo.maxSpendPerRun。単位ごと：USD・credits。--max-spend で変える）
//   料金表に頼らず「残高の差」で数えるので、料金が変わっても正しく止まる。使った量は仕事ごとに記録する（tripo spend で合計）
// ・クラウドの作業環境：鍵はネットワークの秘密として登録し、TRIPO_API_KEY には仮の値（例：proxy）を入れる。
//   通信の途中で本物の鍵に差しかわる（鍵の値はこのプログラムにもログにも出てこない）
import path from 'node:path';
import fs from 'node:fs';
import {
  abs,
  rel,
  log,
  secret,
  readJSON,
  writeJSON,
  download,
  exists,
  loadManifest,
  findAsset,
  ensureDir,
} from './util.mjs';

// 送り先と記録ファイル（テストでは環境変数で差しかえる）
const base = () => process.env.TRIPO_BASE_URL || 'https://openapi.tripo3d.ai';
const tasksFile = () =>
  process.env.PIPE_TRIPO_TASKS ? path.resolve(process.env.PIPE_TRIPO_TASKS) : abs('assets/_raw/tripo-tasks.json');
const TERMINAL = new Set(['success', 'failed', 'cancelled', 'banned', 'expired']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function key() {
  const k = secret('TRIPO_API_KEY');
  if (!k) {
    throw new Error(
      'TRIPO_API_KEY がない。.env.local に TRIPO_API_KEY=tsk_… と書くか、環境変数で渡す（クラウドの作業環境ではネットワークの秘密として登録）',
    );
  }
  return k;
}

async function api(method, p, body) {
  const r = await fetch(base() + p, {
    method,
    headers: {
      Authorization: `Bearer ${key()}`,
      Accept: 'application/json',
      ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const text = await r.text();
  let j;
  try {
    j = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Tripo ${method} ${p}: HTTP ${r.status} ${text.slice(0, 200)}`);
  }
  if (!r.ok || (j.code !== undefined && j.code !== 0)) {
    throw new Error(`Tripo ${method} ${p}: HTTP ${r.status} code=${j.code} ${j.message || ''} ${j.suggestion || ''}`);
  }
  return 'data' in j ? j.data : j;
}

export const balance = () => api('GET', '/v3/account/balance');
// 残高：アカウントによって「お金（USD など）」か「クレジット」で返ってくる。お金の欄があればそちらを使う
// 例（2026-12 に実際に返ってきた形）：{"balance":0,"currency":"USD","frozen":0,"balance_amount":"0.00","frozen_amount":"0.00"}
export function money(b) {
  if (b?.currency && b?.balance_amount != null) return { value: Number(b.balance_amount), unit: String(b.currency) };
  return { value: Number(b?.balance ?? NaN), unit: 'credits' };
}
export const fmtMoney = (v, unit) =>
  unit === 'USD'
    ? `$${Number(v).toFixed(2)}`
    : unit === 'credits'
      ? `${Math.round(v * 100) / 100} クレジット`
      : `${v} ${unit}`;
const round = (x) => Math.round(x * 10000) / 10000;

// ---------- 使いすぎ防止 ----------
// 上限は単位ごと（manifest の tripo.maxSpendPerRun：{"USD": 3, "credits": 300}）。
// 単位の上限が書かれていなければ、送らずに止まる（知らない単位で使いすぎないため）
const guard = { start: null, now: null, unit: null, caps: {}, override: null, cap: null, minBalance: 0, maxTask: 0 };
export function setBudget({ caps, override, minBalance } = {}) {
  Object.assign(guard, { start: null, now: null, unit: null, cap: null, maxTask: 0 });
  if (caps && typeof caps === 'object') guard.caps = caps;
  else if (caps != null) guard.caps = { credits: Number(caps) }; // 数だけの書き方はクレジットとみなす
  guard.override = override != null && override !== '' && override !== true ? Number(override) : null;
  if (minBalance != null) guard.minBalance = Number(minBalance);
}
export const budgetState = () => ({ ...guard, spent: guard.start === null ? 0 : round(guard.start - guard.now) });
export class BudgetError extends Error {
  constructor(msg) {
    super(msg);
    this.budget = true;
  }
}
async function readMoney() {
  const { value, unit } = money(await balance());
  if (!Number.isFinite(value)) {
    throw new BudgetError('残高が読めないので止めた（tripo balance --raw で返事の形を確かめる）');
  }
  if (guard.start === null) {
    guard.start = value;
    guard.unit = unit;
    guard.cap = guard.override ?? (guard.caps[unit] != null ? Number(guard.caps[unit]) : null);
    if (guard.cap === null) {
      throw new BudgetError(
        `残高の単位が ${unit}。assets/pipeline.json の tripo.maxSpendPerRun に "${unit}" の上限を書くまで送らない`,
      );
    }
  } else if (unit !== guard.unit) {
    throw new BudgetError(`残高の単位が途中で変わった（${guard.unit} → ${unit}）ので止めた`);
  }
  guard.now = value;
  return value;
}
// 新しい仕事を送る前に：この実行で使った量＋いちばん高かった仕事の量が上限をこえるなら止める
async function checkBudget(label) {
  const now = await readMoney();
  const spent = round(guard.start - now);
  const f = (v) => fmtMoney(v, guard.unit);
  if (spent >= guard.cap || spent + guard.maxTask > guard.cap) {
    throw new BudgetError(
      `この実行で使ったのは ${f(spent)}（上限 ${f(guard.cap)}）。${label} は送らずに止めた。続けるなら --max-spend を上げる`,
    );
  }
  if (now <= guard.minBalance) {
    throw new BudgetError(`残高が ${f(now)}。API の残高を買い足す（${label} は送っていない）`);
  }
  return now;
}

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
      if (t.status !== 'success') {
        throw new Error(`Tripo の仕事 ${taskId} が ${t.status}：${t.error_code || ''} ${t.error_msg || ''}`);
      }
      return t;
    }
    process.stdout.write(`\r  ${taskId} ${t.status} ${t.progress ?? 0}%   `);
    if (Date.now() - t0 > timeout) throw new Error(`Tripo の仕事 ${taskId} が時間切れ`);
    await sleep(iv);
    iv = Math.min(iv * 1.5, 15000);
  }
}
const modelUrl = (t) => t.output?.model_url || t.output?.pbr_model || t.output?.model || t.output?.base_model;
const imageUrl = (t) =>
  t.output?.generated_image_url || t.output?.generated_image || t.output?.image_url || t.output?.image;

// T ポーズの絵を作る（image-to-image の t_pose テンプレート。Studio の「T ポーズに直す」と同じ。名前は t_pose：2026-12 に API の返事で確認。ほかに character_completion・3d_enhance・variants・figure）
// マニフェスト：source.tripo.tpose = { from: 元の絵, template?: 't_pose', prompt?: 付け足す指示, review?: false で止まらない }
//   いくつかの絵から作るとき：{ inputs: [絵柄の見本, キャラの見本, …], prompt: 指示 }（テンプレートは template を書いたときだけ）
//   例：ユウのデザイン画の絵柄で、ゲームの手づくりのキャラ（色・髪形）を描き直して T ポーズに
const I2I = '/v3/generation/image-to-image';
export function tposePayload(T) {
  const p = T.tpose || {};
  if (p.inputs?.length) {
    if (!p.prompt) throw new Error('source.tripo.tpose.inputs を使うときは prompt（指示）を書く');
    return {
      inputs: p.inputs.map((f) => `@file:${f}`),
      prompt: p.prompt,
      ...(p.template ? { template: p.template } : {}),
      ...(p.extra || {}),
    };
  }
  if (!p.from) throw new Error('source.tripo.tpose.from（元の絵）がない');
  return {
    input: `@file:${p.from}`,
    template: p.template || 't_pose',
    ...(p.prompt ? { prompt: p.prompt } : {}),
    ...(p.extra || {}),
  };
}
// 動きをつける（retarget）。形も一緒に出す（export_with_geometry。既定の false だと動きだけのファイルになる）。
// その場で動く（animate_in_place。ゲームがキャラを動かすので、走っても前に進まない方がよい）。manifest の tripo.retarget で変えられる
const noNotes = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !k.startsWith('_'))); // 「_note」などのメモは送らない
export function animatePayload(m, T, input) {
  return {
    input,
    animations: (T.animations || m.tripo?.animations || []).slice(0, 5),
    export_with_geometry: true,
    animate_in_place: true,
    ...noNotes(m.tripo?.retarget),
  };
}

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
    return {
      route: '/v3/generation/text-to-model',
      payload: {
        prompt: T.prompt + (isChar ? s.characterSuffix || '' : '') + (s.suffix || ''),
        ...(s.negative ? { negative_prompt: s.negative } : {}),
        ...common,
      },
    };
  }
  if (T.mode === 'image') {
    return { route: '/v3/generation/image-to-model', payload: { input: `@file:${T.image}`, ...common } };
  }
  if (T.mode === 'multiview') {
    return {
      route: '/v3/generation/multiview-to-model',
      payload: { inputs: T.images.map((x) => (x ? `@file:${x}` : null)), ...common },
    };
  }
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
    a.source.tripo.rig
      ? `骨入れ：${JSON.stringify(m.tripo.rig)}（Mixamo 形式）。動き：${(m.tripo.animations || []).join(', ')}`
      : '',
    `ダウンロード：GLB を assets/_inbox/${a.id}.glb に置く（または ${a.raw}）`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function resolveFiles(payload) {
  const fix = async (v) => (typeof v === 'string' && v.startsWith('@file:') ? upload(v.slice(6)) : v);
  if (payload.input) payload.input = await fix(payload.input);
  if (payload.inputs) payload.inputs = await Promise.all(payload.inputs.map(fix));
  return payload;
}

// 1つの素材を最後まで：生成 →（骨入れ → 動き）→ ダウンロード（raw へ）
export async function generateAsset(m, a, { dryRun = false, force = false } = {}) {
  const tasks = await readJSON(tasksFile(), {});
  const rec = tasks[a.id] || {};
  const T = a.source.tripo || {};
  const plan = [];
  const { route, payload } = buildPayload(m, a);
  // 元の絵（T ポーズ）がなく、作り方（tpose）が書いてあれば、先に絵を作る
  const needTpose = T.mode === 'image' && T.tpose && !exists(abs(T.image));
  if (needTpose) {
    plan.push({
      step: 'tpose',
      route: I2I,
      payload: tposePayload(T),
      note: `→ ${T.image}${T.tpose.review === false ? '' : '（できたら止まる。絵を見てから、もう一度 build）'}`,
    });
  }
  plan.push({ step: 'generate', route, payload });
  if (T.rig) {
    plan.push({
      step: 'rig',
      route: '/v3/animations/rig',
      payload: { input: '<generate の task_id>', ...noNotes(m.tripo.rig) },
    });
  }
  if (T.animate) {
    plan.push({ step: 'animate', route: '/v3/animations/retarget', payload: animatePayload(m, T, '<rig の task_id>') });
  }
  if (dryRun) {
    log.info(`[dry-run] ${a.id}`);
    for (const p of plan) {
      log.info(`  ${p.step}: POST ${base()}${p.route}${p.note ? ` ${p.note}` : ''}\n  ${JSON.stringify(p.payload)}`);
    }
    return { dryRun: true, plan };
  }

  const save = async () => {
    tasks[a.id] = rec;
    await writeJSON(tasksFile(), tasks);
  };
  // 1つの仕事：前に送ったものがあれば使い回す。新しく送るときは上限を確かめ、終わったら使った量を記録する
  const step = async (name, rt, body) => {
    if (rec[name] && !force) {
      log.info(`  ${name}：前の仕事を使う ${rec[name]}`);
      return wait(rec[name]);
    }
    const before = await checkBudget(`${a.id} の ${name}`);
    rec[name] = await submit(rt, await resolveFiles(structuredClone(body)));
    rec[`${name}_at`] = new Date().toISOString();
    await save();
    log.step(`${a.id} ${name} を送った（${rec[name]}）`);
    const t = await wait(rec[name]);
    const cost = round(before - (await readMoney()));
    rec[`${name}_cost`] = cost;
    rec.cost_unit = guard.unit;
    guard.maxTask = Math.max(guard.maxTask, cost);
    await save();
    log.info(`\n  ${name}：${fmtMoney(cost, guard.unit)} 使った（残り ${fmtMoney(guard.now, guard.unit)}）`);
    return t;
  };
  if (needTpose) {
    const t = await step('tpose', I2I, tposePayload(T));
    const u = imageUrl(t);
    if (!u) throw new Error(`${a.id}: T ポーズの仕事の出力に絵がない ${JSON.stringify(t.output).slice(0, 200)}`);
    // 返ってくる形式（png・jpg・webp）によらず PNG にそろえて置く
    const dest = abs(T.image);
    const tmp = `${dest}.download`;
    await ensureDir(path.dirname(dest));
    await download(u, tmp);
    const sharp = (await import('sharp')).default;
    await sharp(tmp).png().toFile(dest);
    fs.rmSync(tmp, { force: true });
    rec.tpose_image = T.image;
    await save();
    log.ok(`\n${a.id}：T ポーズの絵 → ${T.image}`);
    if (T.tpose.review !== false) {
      log.warn(
        `${a.id}：絵を見て、よければもう一度 build する（3D はまだ作っていない）。気に入らなければ絵を消して tripo gen ${a.id} --force`,
      );
      return { review: T.image, tasks: rec };
    }
  }
  let last = await step('generate', route, payload);
  let finalId = rec.generate;
  if (T.rig) {
    last = await step('rig', '/v3/animations/rig', { input: finalId, ...noNotes(m.tripo.rig) });
    finalId = rec.rig;
  }
  if (T.animate) {
    last = await step('animate', '/v3/animations/retarget', animatePayload(m, T, finalId));
    finalId = rec.animate;
  }
  const url = modelUrl(last);
  if (!url) throw new Error(`${a.id}: 出力に model_url がない ${JSON.stringify(last.output).slice(0, 200)}`);
  await ensureDir(path.dirname(abs(a.raw)));
  await download(url, abs(a.raw));
  if (last.output?.rendered_image_url || last.output?.rendered_image) {
    await download(
      last.output.rendered_image_url || last.output.rendered_image,
      abs(a.raw.replace(/\.glb$/, '_preview.webp')),
    ).catch(() => {});
  }
  rec.final = finalId;
  rec.downloaded_at = new Date().toISOString();
  await save();
  log.ok(`\n${a.id} → ${a.raw}`);
  return { raw: a.raw, tasks: rec };
}

// これまでに使った量（仕事ごとの記録の合計。単位ごと）
// 素材ごとの仕事の記録（出典を書くときに使う）
export async function taskRecord(id) {
  return (await readJSON(tasksFile(), {}))[id] || null;
}

export async function spendReport() {
  const tasks = await readJSON(tasksFile(), {});
  const total = {};
  log.info('素材                     T ポーズ  生成      骨入れ    動き      合計      いつ');
  for (const [id, r] of Object.entries(tasks)) {
    const unit = r.cost_unit || 'credits';
    const c = ['tpose', 'generate', 'rig', 'animate'].map((k) => r[`${k}_cost`] ?? r[`${k}_credits`]);
    const sum = round(c.reduce((x, y) => x + (Number(y) || 0), 0));
    total[unit] = round((total[unit] || 0) + sum);
    const f = (x) => (x == null ? '-' : fmtMoney(x, unit)).padStart(8);
    log.info(
      `${id.padEnd(24)} ${f(c[0])}  ${f(c[1])}  ${f(c[2])}  ${f(c[3])}  ${f(sum)}   ${(r.tpose_at || r.generate_at || '').slice(0, 10)}`,
    );
  }
  log.info(
    `\n合計 ${
      Object.entries(total)
        .map(([u, v]) => fmtMoney(v, u))
        .join('・') || 'なし'
    }（記録：${rel(tasksFile())}）`,
  );
  return { total, tasks };
}

export async function cli(args) {
  const [, sub, id] = args._;
  if (sub === 'balance') {
    const b = await balance();
    const { value, unit } = money(b);
    log.info(
      `残高 ${fmtMoney(value, unit)}${Number(b.frozen_amount ?? b.frozen) ? `（使用中 ${b.frozen_amount ?? b.frozen}）` : ''}`,
    );
    if (args.raw) log.info(JSON.stringify(b));
    return b;
  }
  if (sub === 'spend') return spendReport();
  if (sub === 'status') {
    const t = await getTask(id);
    log.info(JSON.stringify(t, null, 2));
    return t;
  }
  if (sub === 'download') {
    const t = await getTask(id);
    const u = modelUrl(t);
    await download(u, abs(args._[3] || `assets/_inbox/${id}.glb`));
    return;
  }
  const m = await loadManifest();
  if (sub === 'sheet') {
    // Studio で手で作るときの「貼りつけ用シート」（全部、または指定の素材）
    const ids = args._.slice(2);
    const list = m.assets.filter((a) => a.source?.tripo && (!ids.length || ids.includes(a.id)));
    const out = list.map((a) => studioSheet(m, a)).join('\n\n');
    if (args.out) {
      fs.writeFileSync(abs(args.out), `${out}\n`);
      log.ok(`→ ${args.out}`);
    } else log.info(out);
    return out;
  }
  if (sub === 'gen') {
    const a = findAsset(m, id);
    if (!a.source?.tripo) throw new Error(`${id} には source.tripo がない`);
    setBudget({
      caps: m.tripo?.maxSpendPerRun ?? m.tripo?.maxCreditsPerRun,
      override: args['max-spend'] ?? args['max-credits'],
      minBalance: m.tripo?.minBalance,
    });
    return generateAsset(m, a, { dryRun: !!args['dry-run'], force: !!args.force });
  }
  throw new Error(
    '使い方：pipe tripo balance | spend | gen <素材id> [--dry-run] [--max-spend N] | sheet [素材id…] [--out file] | status <task_id> | download <task_id> [dest]',
  );
}
