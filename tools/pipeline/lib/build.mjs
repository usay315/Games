// マニフェスト（assets/pipeline.json）どおりに、素材をまとめて「取る → 作る → 軽くする → 検査」する
// ・すでにできている所は飛ばす（何度実行しても同じ結果。お金のかかる生成は記録を見て二度しない）
// ・APIキーがない生成は「やることリスト」に出す（Studio に貼る文と、ダウンロードの置き場所）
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

// 受け取り箱（assets/_inbox）：Tripo Studio などから落としたファイルを「素材id.glb」か raw と同じ名前で置くと、raw に移す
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

// raw を用意する：受け取り箱 → GitHub のリリース → Tripo API → 仮置き（placeholder）の順
// ・仮置きで用意した raw は state に印をつけ、あとで Tripo のキーが使えるようになったら作り直す
async function ensureRaw(m, a, opts, todo, state) {
  const releaseUrl = (rs) => `https://github.com/${m.repo || 'usay315/Games'}/releases/download/${rs.tag}/${rs.file}`;
  // 元の絵がなくても、T ポーズの作り方（tpose）が書いてあれば Tripo で作れる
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
      // 前に送った仕事があれば使い回す（仮置きでも作り直しの二重払いはしない）。わざと作り直すのは tripo gen <id> --force
      const r = await tripo.generateAsset(m, a, { dryRun: opts.dryRun });
      // T ポーズの絵ができたところで止まった：人（か Claude）が絵を見てから、もう一度 build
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

// モデルの出典：どこで作ったか（Tripo API の仕事・GitHub のリリース・仮置き・受け取り箱）を credits に書く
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

function optimizeOptions(m, a) {
  const c = contractFor(m, a);
  const o = a.optimize || {};
  return {
    height: a.height,
    faces: o.faces ?? (c.maxTris ? Math.floor(c.maxTris * 0.95) : undefined),
    simplifyError: o.simplifyError, // 形のくずれの上限（既定は 0.01、骨入りは 0.005）。もっと減らしたいときに上げる
    tex: o.tex ?? c.maxTex,
    compress: o.compress ?? m.compress ?? 'draco',
    format: o.format ?? 'webp',
    roughMin: o.roughMin ?? c.roughMin,
    metalMax: o.metalMax ?? c.metalMax,
    yaw: o.yaw ?? 0,
    align: o.align, // 'long'：長い物（ラケット）の向きそろえ。height を長さに使う
    top: o.top,
    hollow: o.hollow, // ラケットの頭の内側（ガット）を抜く
    colorOnly: o.colorOnly, // 色の絵だけ残す（ゲームが Lambert の 軽い 材質で 描く 小物。凹凸・粗さ・影の 絵を 外して 軽く）
    ktx2: ktx2Options(m, o.ktx2, a.contract || a.kind), // GPU に 縮めたまま 載る KTX2 に（マニフェストの いちばん上の ktx2 が 全部の モデルの 決まり。ktx2.contracts で 種類ごとに 上書き）
  };
}

export async function buildAsset(m, a, opts = {}, todo = [], state = {}) {
  const only = opts.only;
  const want = (s) => !only || only.includes(s);
  const res = { id: a.id, steps: [] };
  if (a.source?.polyhaven) {
    const s = a.source;
    // テクスチャは元データ（assets/_raw/tex/…）に取ってから、ゲーム用に縮小・変換して out に書く
    const rawDir = a.kind === 'pbr' ? `assets/_raw/tex/${a.name || a.id}` : null;
    // 空の絵（kind: sky）：色調整ずみの JPG を assets/_raw/sky/ に取ってから、上半分を切り出して色を整える（a.sky）
    const rawSky = a.kind === 'sky' ? `assets/_raw/sky/${a.name || a.id}.jpg` : null;
    const out = a.kind === 'hdri' ? path.dirname(a.out) : rawDir || rawSky || a.out;
    if (want('fetch')) {
      if (opts.dryRun) {
        log.info(`[dry-run] ${a.id}: Poly Haven ${s.polyhaven} ${rawSky ? '色調整ずみの JPG' : s.res} → ${out}`);
      } else if (rawSky) {
        await ph.getSky(s.polyhaven, { out: path.dirname(rawSky), name: a.name || a.id });
        res.steps.push('fetch');
      } else {
        await ph.get(s.polyhaven, { res: s.res || '1k', maps: s.maps, out, name: a.name });
        res.steps.push('fetch');
      }
    }
    if (rawSky && want('optimize')) {
      const k = { width: 4096, top: 0.5, ...(a.sky || {}) };
      if (opts.dryRun) {
        log.info(
          `[dry-run] ${a.id}: 上 ${k.top * 100}% を はば ${k.width}px に・色の調整 ${JSON.stringify({ modulate: k.modulate, tint: k.tint, levels: k.levels })} → ${a.out}${ktx2Options(m, a.ktx2) ? `（と ${a.out.replace(/\.\w+$/, '.ktx2')}）` : ''}`,
        );
      } else if (exists(abs(rawSky))) {
        const size = await ph.makeSky(abs(rawSky), abs(a.out), k);
        const credit = (await readJSON(CREDITS_JSON, [])).find((c) => c.file === rawSky);
        if (credit) {
          await addCredit({
            ...credit,
            file: a.out,
            note: `色調整ずみの JPG の上 ${k.top * 100}%・${k.width}px・色を調整`,
          });
        }
        log.ok(`${a.out}  ${fmtBytes(size)}`);
        res.steps.push('sky');
        // KTX2 の 空（JPG の となりに .ktx2）。ゲームは KTX2 を 先に 読み、読めなければ JPG。
        // 空の ドームは 絵の 上下を 返して 読む（flipY）が、KTX2 は 読むときに 返せないので、作るときに 返しておく
        const kx = ktx2Options(m, a.ktx2);
        if (kx) {
          const dst = a.out.replace(/\.\w+$/, '.ktx2');
          const buf = await encodeImage(await fsp.readFile(abs(a.out)), {
            color: true,
            quality: kx.quality ?? 128,
            flipY: true,
          });
          await fsp.writeFile(abs(dst), buf);
          if (credit) await addCredit({ ...credit, file: dst, note: `${a.out} を KTX2（Basis ETC1S）に` });
          log.ok(`${dst}  ${fmtBytes(buf.length)}`);
          res.steps.push('ktx2');
        }
      }
    }
    if (rawDir && want('optimize') && !opts.dryRun && exists(abs(rawDir))) {
      const p = { max: 1024, format: 'jpg', quality: 82, ...(a.post || {}) };
      const kx = ktx2Options(m, a.ktx2);
      const kmaps = pbrKTX2Maps(m, a);
      let nk = 0;
      await ensureDir(abs(a.out));
      for (const f of await fsp.readdir(abs(rawDir))) {
        const isColor = /_diff\./.test(f);
        const dst = path.join(abs(a.out), f.replace(/\.\w+$/, `.${p.format}`));
        let img = sharp(path.join(abs(rawDir), f)).resize(p.max, p.max, { fit: 'inside', withoutEnlargement: true });
        // 法線・粗さは色ではないので、色の圧縮（クロマの間引き）をしない
        img =
          p.format === 'webp'
            ? img.webp({ quality: p.quality, smartSubsample: isColor })
            : img.jpeg({ quality: p.quality, chromaSubsampling: isColor ? '4:2:0' : '4:4:4', mozjpeg: true });
        await img.toFile(dst);
        const st = await fsp.stat(dst);
        const credit = (await readJSON(CREDITS_JSON, [])).find((c) => c.file === rel(path.join(abs(rawDir), f)));
        if (credit) await addCredit({ ...credit, file: rel(dst), note: `${credit.note}→${p.max}px` });
        log.ok(`${rel(dst)}  ${fmtBytes(st.size)}`);
        // KTX2 の 質感（VS-1d：JPG の となりに .ktx2）。ゲームは KTX2 を 先に 読み、読めなければ JPG（js/assets.js の loadPBR）
        // ・JPG は 読むときに 上下を 返す（flipY）が、KTX2 は 返せないので、作るときに 返しておく（しきつめる 絵も 凹凸の 向きも 同じに なる）
        // ・ktx2.linear：色の 名前（_diff）でも 色では なく 使う 絵（コートの かげり＝aoMap）は sRGB に しない
        const map = path
          .basename(f)
          .replace(/\.\w+$/, '')
          .replace(new RegExp(`^${a.name || a.id}_`), '');
        if (kmaps.includes(map)) {
          const kdst = dst.replace(/\.\w+$/, '.ktx2');
          const buf = await encodeImage(await fsp.readFile(dst), {
            color: isColor && !(kx.linear || []).includes(map),
            normal: /^nor/.test(map),
            quality: kx.quality ?? 128,
            flipY: true,
          });
          await fsp.writeFile(kdst, buf);
          if (credit) await addCredit({ ...credit, file: rel(kdst), note: `${rel(dst)} を KTX2（Basis ETC1S）に` });
          log.ok(`${rel(kdst)}  ${fmtBytes(buf.length)}`);
          nk++;
        }
      }
      res.steps.push('resize');
      if (nk) res.steps.push('ktx2');
    }
    return res;
  }
  if (a.kind === 'model') {
    if (want('fetch') || want('generate')) {
      if (!(await ensureRaw(m, a, opts, todo, state))) return res;
    }
    if (!exists(abs(a.raw))) return res;
    const o = optimizeOptions(m, a);
    const st = await fsp.stat(abs(a.raw));
    const key = hash({ o, raw: [st.size, st.mtimeMs] });
    if (want('optimize')) {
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
    if (want('validate') && exists(abs(a.out))) {
      const v = await validateAsset(m, a);
      printResult(v);
      res.valid = v.ok;
    }
    if (exists(abs(a.out)) && !opts.dryRun) await modelCredit(m, a, state);
    return res;
  }
  if (a.kind === 'font') {
    if (want('fetch') || want('optimize')) {
      const r = await buildFont(m, a, opts, state);
      if (!r.dryRun && !r.skipped) res.steps.push('subset');
    }
    return res;
  }
  if (a.kind === 'icon') {
    if (want('fetch') || want('optimize')) {
      const r = await buildIcon(m, a, opts, state);
      if (!r.dryRun && !r.skipped) res.steps.push('icon');
    }
    return res;
  }
  if (a.kind === 'sfx' || a.kind === 'bgm') {
    const n = a.source?.elevenlabs?.variations || 1;
    const have = Array.from({ length: n }, (_, i) => exists(abs(`assets/_raw/audio/${a.id}_${i}.mp3`))).every(Boolean);
    if (!have) {
      if (secret('ELEVENLABS_API_KEY') && opts.generate !== false && want('generate')) {
        await audio.generateAsset(m, a, { dryRun: opts.dryRun });
      } else {
        todo.push({ id: a.id, what: `ElevenLabs で作る（キーを登録すれば自動：ELEVENLABS_API_KEY）` });
        return res;
      }
    }
    if (want('optimize') && !opts.dryRun) {
      const outs = await audio.processAsset(m, a);
      res.steps.push(`post×${outs.length}`);
    }
    return res;
  }
  return res;
}

// まとめて作る順番（manifest の batches）。例：build --batch 1
export function batchIds(m, name) {
  const b = (m.batches || {})[name];
  if (!b) {
    throw new Error(`batches に「${name}」がない（あるもの：${Object.keys(m.batches || {}).join(', ') || 'なし'}）`);
  }
  return b.ids || b;
}

export async function build(ids = [], opts = {}) {
  const m = await loadManifest();
  const state = await readJSON(STATE, {});
  const todo = [];
  if (opts.batch) ids = [...ids, ...batchIds(m, opts.batch)];
  const pick = ids.length
    ? m.assets.filter((a) => ids.some((id) => a.id === id || a.id.startsWith(`${id}.`)))
    : m.assets;
  // お金のかかる生成の上限（1回の実行で使ってよいクレジット）
  tripo.setBudget({
    caps: m.tripo?.maxSpendPerRun ?? m.tripo?.maxCreditsPerRun,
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

// どこまでできているか
export async function status() {
  const m = await loadManifest();
  const rows = [];
  for (const a of m.assets) {
    const out = a.kind === 'sfx' || a.kind === 'bgm' ? audio.outFiles(a).every(exists) : exists(abs(a.out));
    const raw = a.raw
      ? exists(abs(a.raw))
      : a.kind === 'sfx' || a.kind === 'bgm'
        ? exists(abs(`assets/_raw/audio/${a.id}_0.mp3`))
        : null;
    const src = a.source?.polyhaven
      ? 'Poly Haven'
      : a.source?.release
        ? 'リリース'
        : a.source?.tripo
          ? 'Tripo'
          : a.source?.elevenlabs
            ? 'ElevenLabs'
            : a.kind === 'font'
              ? 'フォント'
              : a.kind === 'icon'
                ? 'ロゴ（コード）'
                : '?';
    rows.push({ id: a.id, kind: a.kind, src, raw, out });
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
    log.info(`\n${rows.length}個中 ${done}個 できている`);
    return rows;
  }
  const ids = args._.slice(1);
  const r = await build(ids, {
    dryRun: !!args['dry-run'],
    force: !!args.force,
    only: args.only ? list(args.only) : null,
    generate: args['no-generate'] ? false : true,
    batch: args.batch,
    maxSpend: args['max-spend'] ?? args['max-credits'],
  });
  if (r.results.some((x) => x.error || x.valid === false)) process.exitCode = 1;
  return r;
}
