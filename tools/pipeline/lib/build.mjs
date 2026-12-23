// マニフェスト（assets/pipeline.json）のとおりに、素材をまとめて取る・作る・軽くする・検査する
// できている所は飛ばすので、何度実行しても結果は同じ。お金のかかる生成は送った記録を見て、二重に送らない。
// API キーがなくて作れない素材は、人がすることの一覧に出す
import path from 'node:path';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import {
  abs,
  rel,
  log,
  exists,
  loadManifest,
  contractFor,
  readJSON,
  writeJSON,
  download,
  secret,
  ensureDir,
  list,
  fmtBytes,
  addCredit,
  pruneCredits,
  CREDITS_JSON,
} from './util.mjs';
import * as ph from './polyhaven.mjs';
import * as tripo from './tripo.mjs';
import * as audio from './audio.mjs';
import { buildFont } from './fonts.mjs';
import { buildIcon } from './icons.mjs';
import { optimize } from './glb.mjs';
import { encodeImage, ktx2Options, pbrKTX2Maps } from './ktx2.mjs';
import sharp from 'sharp';
import { validateAsset, printResult } from './validate.mjs';

const STATE = abs('assets/_raw/.state.json');
const INBOX = abs('assets/_inbox');
const hash = (o) => crypto.createHash('md5').update(JSON.stringify(o)).digest('hex').slice(0, 12);

// 受け取り箱（assets/_inbox）のファイルを raw に移す。ファイル名は「素材id.glb」か、raw と同じ名前
async function takeFromInbox(a) {
  if (!exists(INBOX) || !a.raw) return false;
  const ext = path.extname(a.raw);
  for (const name of [`${a.id}${ext}`, path.basename(a.raw)]) {
    const f = path.join(INBOX, name);
    if (exists(f)) {
      await ensureDir(path.dirname(abs(a.raw)));
      await fsp.rename(f, abs(a.raw));
      log.ok(`受け取り箱から：${name} → ${a.raw}`);
      return true;
    }
  }
  return false;
}

// 元データ（raw）を用意する。受け取り箱、GitHub のリリース、Tripo の API、仮置き（placeholder）の順に探す
// 仮置きで用意した素材は state に印を付け、Tripo のキーが使えるようになったら作りなおす
async function ensureRaw(m, a, opts, todo, state) {
  const releaseUrl = (rs) => `https://github.com/${m.repo || 'usay315/Games'}/releases/download/${rs.tag}/${rs.file}`;
  // 元の絵がなくても、T ポーズの絵の作り方（tpose）があれば Tripo で作れる
  const tripoReady =
    a.source?.tripo &&
    secret('TRIPO_API_KEY') &&
    opts.generate !== false &&
    !(a.source.tripo.image && !exists(abs(a.source.tripo.image)) && !a.source.tripo.tpose);
  if (exists(abs(a.raw)) && !(state[a.id]?.placeholder && tripoReady)) {
    if (state[a.id]?.placeholder) {
      todo.push({
        id: a.id,
        what: `いまは仮（${a.source.placeholder.note || '色なし'}）。Tripo で作って assets/_inbox/${a.id}.glb に置くと差しかわる`,
      });
    }
    return true;
  }
  if (await takeFromInbox(a)) {
    if (state[a.id]) delete state[a.id].placeholder;
    return true;
  }
  const rs = a.source?.release;
  if (rs) {
    if (opts.dryRun) {
      log.info(`[dry-run] ${a.id}: ${releaseUrl(rs)} → ${a.raw}`);
      return false;
    }
    await download(releaseUrl(rs), abs(a.raw));
    log.ok(`リリースから：${rs.tag}/${rs.file} → ${a.raw}`);
    return true;
  }
  if (a.source?.tripo) {
    if (tripoReady) {
      // 仮置きから作りなおすときも、前に送った仕事があれば使い回す。わざと作りなおすには tripo gen <id> --force を使う
      const r = await tripo.generateAsset(m, a, { dryRun: opts.dryRun });
      // T ポーズの絵ができたら止める。人が絵を確かめてから、もう一度 build する
      if (r.review) {
        todo.push({ id: a.id, what: `T ポーズの絵 ${r.review} を見る。よければもう一度 build（3D・骨・動き）` });
        return false;
      }
      if (!r.dryRun && state[a.id]) {
        delete state[a.id].placeholder;
        state[a.id].key = null;
      }
      return !r.dryRun;
    }
    if (a.source.tripo.image && !exists(abs(a.source.tripo.image))) {
      todo.push({
        id: a.id,
        what: a.source.tripo.tpose
          ? `Tripo の鍵があれば ${a.source.tripo.tpose.from} から T ポーズの絵を作る`
          : `デザイン画 ${a.source.tripo.image} を用意する`,
      });
    } else {
      todo.push({
        id: a.id,
        what: `Tripo で作って assets/_inbox/${a.id}.glb に置く（貼りつけ用：pipe tripo sheet ${a.id}）`,
      });
    }
  }
  const ph = a.source?.placeholder;
  if (ph) {
    if (opts.dryRun) {
      log.info(`[dry-run] ${a.id}: 仮置き ${releaseUrl(ph)} → ${a.raw}`);
      return false;
    }
    await download(releaseUrl(ph), abs(a.raw));
    state[a.id] = { ...(state[a.id] || {}), placeholder: true };
    log.warn(`${a.id}：仮置き（${ph.note || ph.file}）`);
    return true;
  }
  if (!a.source?.tripo) todo.push({ id: a.id, what: `${a.raw} を用意する（作り方がマニフェストにない）` });
  return false;
}

// モデルをどこで作ったかを出典に書く
async function modelCredit(m, a, state) {
  const rec = await tripo.taskRecord(a.id);
  const T = { ...(m.tripo || {}), ...(a.source?.tripo || {}) };
  const repo = m.repo || 'usay315/Games';
  let entry;
  if (rec?.final || rec?.generate) {
    entry = {
      source: 'Tripo API で生成',
      url: 'https://www.tripo3d.ai/',
      license: 'Tripo の利用規約（有料・API）',
      note: `${T.model_version || ''} task ${rec.final || rec.generate}${rec.generate_at ? `（${rec.generate_at.slice(0, 10)}）` : ''}${
        rec.tpose
          ? `。元の絵：${T.tpose?.from || (T.tpose?.inputs || []).join('・')} を Tripo で T ポーズにした ${rec.tpose_image || T.image}（task ${rec.tpose}）`
          : ''
      }`,
    };
  } else if (state[a.id]?.placeholder && a.source?.placeholder) {
    const p = a.source.placeholder;
    entry = {
      source: 'Tripo（1回目・仮置き）',
      url: `https://github.com/${repo}/releases/tag/${p.tag}`,
      license: 'Tripo の利用規約',
      note: `${p.file}。${p.note || ''}`,
    };
  } else if (a.source?.release) {
    const r = a.source.release;
    entry = {
      source: 'Tripo（GitHub のリリースに置いた生成物）',
      url: `https://github.com/${repo}/releases/tag/${r.tag}`,
      license: 'Tripo の利用規約',
      note: r.file,
    };
  } else entry = { source: '受け取り箱（assets/_inbox）', license: '要確認', note: '出どころを書く' };
  await addCredit({ file: a.out, author: '', ...entry });
}

// 軽量化の設定。素材の optimize を優先し、なければ決まり（contract）の値を使う
function optimizeOptions(m, a) {
  const c = contractFor(m, a);
  const o = a.optimize || {};
  return {
    height: a.height,
    faces: o.faces ?? (c.maxTris ? Math.floor(c.maxTris * 0.95) : undefined),
    // 形のくずれの上限。既定は 0.01、骨入りは 0.005。三角形をもっと減らしたいときに上げる
    simplifyError: o.simplifyError,
    tex: o.tex ?? c.maxTex,
    compress: o.compress ?? m.compress ?? 'draco',
    format: o.format ?? 'webp',
    roughMin: o.roughMin ?? c.roughMin,
    metalMax: o.metalMax ?? c.metalMax,
    yaw: o.yaw ?? 0,
    // 'long' なら、ラケットなど長い物の向きをそろえる。height は長さとして使う
    align: o.align,
    top: o.top,
    hollow: o.hollow, // ラケットの頭の内側を抜く
    // 色のテクスチャだけを残す。ゲームの小物の材質は法線・粗さ・陰（AO）のテクスチャを使わないので、外して軽くする
    colorOnly: o.colorOnly,
    // GPU に圧縮したまま載る KTX2 にする。設定の重ね方は ktx2.mjs の ktx2Options
    ktx2: ktx2Options(m, o.ktx2, a.contract || a.kind),
  };
}

// その段階をするか。--only がなければ全部する
const wants = (opts, step) => !opts.only || opts.only.includes(step);

// Poly Haven の素材（光に使う空・背景の空・質感）を取り、ゲーム用に直す
async function buildPolyhaven(m, a, opts, res) {
  const s = a.source;
  const name = a.name || a.id;
  // 質感のテクスチャは元データ（assets/_raw/tex/）に取り、ゲーム用に縮小・変換して out に書く
  const rawDir = a.kind === 'pbr' ? `assets/_raw/tex/${name}` : null;
  // 空の絵は色調整ずみの JPG を assets/_raw/sky/ に取り、上半分を切り出して a.sky の設定で色を整える
  const rawSky = a.kind === 'sky' ? `assets/_raw/sky/${name}.jpg` : null;
  const out = a.kind === 'hdri' ? path.dirname(a.out) : rawDir || rawSky || a.out;
  if (wants(opts, 'fetch')) {
    if (opts.dryRun) {
      log.info(`[dry-run] ${a.id}: Poly Haven ${s.polyhaven} ${rawSky ? '色調整ずみの JPG' : s.res} → ${out}`);
    } else {
      if (rawSky) await ph.getSky(s.polyhaven, { out: path.dirname(rawSky), name });
      else await ph.get(s.polyhaven, { res: s.res || '1k', maps: s.maps, out, name: a.name });
      res.steps.push('fetch');
    }
  }
  if (!wants(opts, 'optimize')) return;
  if (rawSky) await optimizeSky(m, a, rawSky, opts, res);
  if (rawDir && !opts.dryRun && exists(abs(rawDir))) await optimizePBR(m, a, rawDir, res);
}

// 背景の空の絵。JPG を書き、隣に KTX2 も置く。ゲームは KTX2 を先に読み、読めなければ JPG を使う
async function optimizeSky(m, a, rawSky, opts, res) {
  const k = { width: 4096, top: 0.5, ...(a.sky || {}) };
  const kx = ktx2Options(m, a.ktx2);
  const dst = a.out.replace(/\.\w+$/, '.ktx2');
  if (opts.dryRun) {
    const { modulate, tint, levels } = k;
    log.info(
      `[dry-run] ${a.id}: 上 ${k.top * 100}% を切り出して幅 ${k.width}px に縮小、色の調整 ${JSON.stringify({ modulate, tint, levels })} → ${a.out}${kx ? `（と ${dst}）` : ''}`,
    );
    return;
  }
  if (!exists(abs(rawSky))) return;
  const size = await ph.makeSky(abs(rawSky), abs(a.out), k);
  const credit = (await readJSON(CREDITS_JSON, [])).find((c) => c.file === rawSky);
  if (credit) {
    await addCredit({ ...credit, file: a.out, note: `色調整ずみの JPG の上 ${k.top * 100}%・${k.width}px・色を調整` });
  }
  log.ok(`${a.out}  ${fmtBytes(size)}`);
  res.steps.push('sky');
  if (!kx) return;
  await writeKTX2(abs(a.out), abs(dst), { color: true, quality: kx.quality }, credit);
  res.steps.push('ktx2');
}

// 質感のテクスチャ。縮小して JPG か WebP で書き、ゲームが KTX2 で読む絵は隣に KTX2 も置く（読む側は js/assets.js の loadPBR）
async function optimizePBR(m, a, rawDir, res) {
  const p = { max: 1024, format: 'jpg', quality: 82, ...(a.post || {}) };
  const kx = ktx2Options(m, a.ktx2);
  const kmaps = pbrKTX2Maps(m, a);
  const prefix = new RegExp(`^${a.name || a.id}_`);
  let nk = 0;
  await ensureDir(abs(a.out));
  for (const f of await fsp.readdir(abs(rawDir))) {
    const isColor = /_diff\./.test(f);
    const base = f.replace(/\.\w+$/, '');
    const dst = path.join(abs(a.out), `${base}.${p.format}`);
    let img = sharp(path.join(abs(rawDir), f)).resize(p.max, p.max, { fit: 'inside', withoutEnlargement: true });
    // 法線や粗さは色ではないので、色の間引き（クロマサブサンプリング）をしない
    img =
      p.format === 'webp'
        ? img.webp({ quality: p.quality, smartSubsample: isColor })
        : img.jpeg({ quality: p.quality, chromaSubsampling: isColor ? '4:2:0' : '4:4:4', mozjpeg: true });
    await img.toFile(dst);
    const st = await fsp.stat(dst);
    const credit = (await readJSON(CREDITS_JSON, [])).find((c) => c.file === rel(path.join(abs(rawDir), f)));
    if (credit) await addCredit({ ...credit, file: rel(dst), note: `${credit.note}→${p.max}px` });
    log.ok(`${rel(dst)}  ${fmtBytes(st.size)}`);
    const map = base.replace(prefix, '');
    if (!kmaps.includes(map)) continue;
    // ktx2.linear には、名前が _diff でも色として扱わない絵を書く。コートの陰（aoMap）がこれに当たる
    const color = isColor && !(kx.linear || []).includes(map);
    const kdst = path.join(abs(a.out), `${base}.ktx2`);
    await writeKTX2(dst, kdst, { color, normal: /^nor/.test(map), quality: kx.quality }, credit);
    nk++;
  }
  res.steps.push('resize');
  if (nk) res.steps.push('ktx2');
}

// 絵を KTX2 にして書き、出典も足す。
// ゲームは絵を上下逆に読む（flipY）が、KTX2 は読むときに反転できないので、作るときに反転しておく
async function writeKTX2(src, dst, { quality = 128, ...o }, credit) {
  const buf = await encodeImage(await fsp.readFile(src), { ...o, quality, flipY: true });
  await fsp.writeFile(dst, buf);
  if (credit) await addCredit({ ...credit, file: rel(dst), note: `${rel(src)} を KTX2（Basis ETC1S）に` });
  log.ok(`${rel(dst)}  ${fmtBytes(buf.length)}`);
}

async function buildModel(m, a, opts, res, todo, state) {
  if (wants(opts, 'fetch') || wants(opts, 'generate')) {
    if (!(await ensureRaw(m, a, opts, todo, state))) return;
  }
  if (!exists(abs(a.raw))) return;
  const o = optimizeOptions(m, a);
  const st = await fsp.stat(abs(a.raw));
  const key = hash({ o, raw: [st.size, st.mtimeMs] });
  if (wants(opts, 'optimize')) {
    if (state[a.id]?.key === key && exists(abs(a.out)) && !opts.force) log.info(`  ${a.id}：軽量化ずみ（変更なし）`);
    else if (opts.dryRun) log.info(`[dry-run] ${a.id}: optimize ${a.raw} → ${a.out} ${JSON.stringify(o)}`);
    else {
      const r = await optimize(a.raw, a.out, o);
      state[a.id] = {
        ...(state[a.id] || {}),
        key,
        at: new Date().toISOString(),
        bytes: r.after.bytes,
        tris: r.after.tris,
      };
      log.ok(
        `${a.id}：${fmtBytes(r.before.bytes)} → ${fmtBytes(r.after.bytes)}、三角形 ${r.before.tris.toLocaleString()} → ${r.after.tris.toLocaleString()}`,
      );
      res.steps.push('optimize');
    }
  }
  if (wants(opts, 'validate') && exists(abs(a.out))) {
    const v = await validateAsset(m, a);
    printResult(v);
    res.valid = v.ok;
  }
  if (exists(abs(a.out)) && !opts.dryRun) await modelCredit(m, a, state);
}

async function buildSound(m, a, opts, res, todo) {
  const n = a.source?.elevenlabs?.variations || 1;
  const have = Array.from({ length: n }, (_, i) => exists(abs(`assets/_raw/audio/${a.id}_${i}.mp3`))).every(Boolean);
  if (!have) {
    if (secret('ELEVENLABS_API_KEY') && opts.generate !== false && wants(opts, 'generate')) {
      await audio.generateAsset(m, a, { dryRun: opts.dryRun });
    } else {
      todo.push({ id: a.id, what: `ElevenLabs で作る（キーを登録すれば自動：ELEVENLABS_API_KEY）` });
      return;
    }
  }
  if (wants(opts, 'optimize') && !opts.dryRun) {
    const outs = await audio.processAsset(m, a);
    res.steps.push(`post×${outs.length}`);
  }
}

// 素材を1つ作る。opts.only があれば、その段階だけをする。人がすることは todo に、作った記録は state に足す
export async function buildAsset(m, a, opts = {}, todo = [], state = {}) {
  const res = { id: a.id, steps: [] };
  if (a.source?.polyhaven) await buildPolyhaven(m, a, opts, res);
  else if (a.kind === 'model') await buildModel(m, a, opts, res, todo, state);
  else if (a.kind === 'sfx' || a.kind === 'bgm') await buildSound(m, a, opts, res, todo);
  else if ((a.kind === 'font' || a.kind === 'icon') && (wants(opts, 'fetch') || wants(opts, 'optimize'))) {
    const r = await (a.kind === 'font' ? buildFont : buildIcon)(m, a, opts, state);
    if (!r.dryRun && !r.skipped) res.steps.push(a.kind === 'font' ? 'subset' : 'icon');
  }
  return res;
}

// マニフェストの batches に書いた、まとめて作る素材の id
export function batchIds(m, name) {
  const batches = m.batches || {};
  const ids = batches[name]?.ids;
  if (!ids) {
    const names = Object.keys(batches).filter((k) => batches[k].ids);
    throw new Error(`batches に「${name}」がない（あるもの：${names.join(', ') || 'なし'}）`);
  }
  return ids;
}

export async function build(ids = [], opts = {}) {
  const m = await loadManifest();
  const state = await readJSON(STATE, {});
  const todo = [];
  if (opts.batch) ids = [...ids, ...batchIds(m, opts.batch)];
  const pick = ids.length
    ? m.assets.filter((a) => ids.some((id) => a.id === id || a.id.startsWith(`${id}.`)))
    : m.assets;
  // 1回の実行で、お金のかかる生成に使ってよい上限
  tripo.setBudget({
    caps: m.tripo?.maxSpendPerRun,
    override: opts.maxSpend,
    minBalance: m.tripo?.minBalance,
  });
  const results = [];
  for (const a of pick) {
    log.step(a.id);
    try {
      results.push(await buildAsset(m, a, opts, todo, state));
    } catch (e) {
      log.err(`${a.id}: ${e.message}`);
      results.push({ id: a.id, error: e.message });
      if (e.budget) {
        log.warn('上限・残高のため、ここで止めた（できた所までは保存ずみ。もう一度 build すると続きから）');
        break;
      }
    }
  }
  if (!opts.dryRun) {
    await writeJSON(STATE, state);
    for (const f of await pruneCredits(m)) log.info(`出典から消した（マニフェストにもファイルにもない）：${f}`);
  }
  const b = tripo.budgetState();
  if (b.start !== null && b.cap !== null) {
    log.info(
      `\nTripo：この実行で ${tripo.fmtMoney(b.spent, b.unit)} 使った（上限 ${tripo.fmtMoney(b.cap, b.unit)}、残り ${tripo.fmtMoney(b.now, b.unit)}）`,
    );
  }
  if (todo.length) {
    log.info('\n── 人（またはキーの登録）が要ること ──');
    for (const t of todo) log.info(`・${t.id}：${t.what}`);
  }
  return { results, todo };
}

// status の「出どころ」に出す名前
function sourceLabel(a) {
  if (a.source?.polyhaven) return 'Poly Haven';
  if (a.source?.release) return 'リリース';
  if (a.source?.tripo) return 'Tripo';
  if (a.source?.elevenlabs) return 'ElevenLabs';
  return { font: 'フォント', icon: 'ロゴ（コード）' }[a.kind] ?? '?';
}

// 素材ごとに、元データとゲーム用のファイルがあるかを調べる。元データの場所が決まっていない素材は、raw を null にする
export async function status() {
  const m = await loadManifest();
  const rows = [];
  for (const a of m.assets) {
    const isSound = a.kind === 'sfx' || a.kind === 'bgm';
    const out = isSound ? audio.outFiles(a).every(exists) : exists(abs(a.out));
    const rawFile = a.raw || (isSound ? `assets/_raw/audio/${a.id}_0.mp3` : null);
    const raw = rawFile ? exists(abs(rawFile)) : null;
    rows.push({ id: a.id, kind: a.kind, src: sourceLabel(a), raw, out });
  }
  return rows;
}

export async function cli(args) {
  if (args._[0] === 'status') {
    const rows = await status();
    log.info('素材                     種類    出どころ     元データ  ゲーム用');
    for (const r of rows) {
      log.info(
        `${r.id.padEnd(24)} ${r.kind.padEnd(7)} ${r.src.padEnd(11)} ${r.raw === null ? '   -   ' : r.raw ? '  ✔    ' : '  ・    '}  ${r.out ? '✔' : '・'}`,
      );
    }
    const done = rows.filter((r) => r.out).length;
    log.info(`\n${rows.length}個のうち ${done}個ができている`);
    return rows;
  }
  const ids = args._.slice(1);
  const r = await build(ids, {
    dryRun: !!args['dry-run'],
    force: !!args.force,
    only: args.only ? list(args.only) : null,
    generate: !args['no-generate'],
    batch: args.batch,
    maxSpend: args['max-spend'],
  });
  if (r.results.some((x) => x.error || x.valid === false)) process.exitCode = 1;
  return r;
}
