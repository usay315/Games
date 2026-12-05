// 音：ElevenLabs で効果音（/v1/sound-generation）・BGM（/v1/music）を作り、ffmpeg で後処理する
// ・仕様の出どころ：公式 SDK @elevenlabs/elevenlabs-js 2.81.0（npm）の型定義（2026-12 時点）
// ・Suno は公式の API がなく、利用規約で自動操作（ロボット）を禁じているので使わない。BGM も ElevenLabs Music で作る
import path from 'node:path';
import fsp from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { abs, rel, log, secret, exists, ensureDir, loadManifest, findAsset, readJSON, writeJSON, num, addCredit } from './util.mjs';

const BASE = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';

function key() {
  const k = secret('ELEVENLABS_API_KEY');
  if (!k) throw new Error('ELEVENLABS_API_KEY がない。.env.local に ELEVENLABS_API_KEY=… と書くか、環境変数で渡す');
  return k;
}

async function request(p, query, body) {
  const url = `${BASE}${p}?${new URLSearchParams(query)}`;
  const r = await fetch(url, { method: 'POST', headers: { 'xi-api-key': key(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`ElevenLabs ${p}: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return Buffer.from(await r.arrayBuffer());
}

// 効果音：text（英語で具体的に）、duration（0.5〜30秒）、promptInfluence（0〜1）、loop（つなぎ目なしのループ）
export function sfxRequest(m, src) {
  return {
    path: '/v1/sound-generation',
    query: { output_format: m.elevenlabs?.output_format || 'mp3_44100_128' },
    body: {
      text: src.text,
      ...(src.duration ? { duration_seconds: src.duration } : {}),
      prompt_influence: src.influence ?? 0.5,
      ...(src.loop ? { loop: true } : {}),
      model_id: src.model || m.elevenlabs?.sfx_model || 'eleven_text_to_sound_v2',
    },
  };
}
// BGM：prompt、length_ms（3000〜600000）、instrumental（歌なし）
export function musicRequest(m, src) {
  return {
    path: '/v1/music',
    query: { output_format: m.elevenlabs?.output_format || 'mp3_44100_128' },
    body: {
      prompt: src.prompt,
      ...(src.length_ms ? { music_length_ms: src.length_ms } : {}),
      ...(src.instrumental !== false ? { force_instrumental: true } : {}),
      model_id: src.model || m.elevenlabs?.music_model || 'music_v1',
    },
  };
}

// ---------- 後処理（ffmpeg） ----------
function ff(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
  return r;
}
export function duration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', abs(file)], { encoding: 'utf8' });
  return Number(r.stdout.trim());
}
// 平均といちばん大きい所（dBFS）。短い音でも測れる
export function levels(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', abs(file), '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const g = (k) => Number((r.stderr.match(new RegExp(`${k}:\\s+(-?[\\d.]+) dB`)) || [])[1]);
  return { mean: g('mean_volume'), max: g('max_volume') };
}
// 音の大きさ（LUFS）を測る（0.4秒未満の音は -70 になる＝測れない）
export function loudness(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', abs(file), '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const I = r.stderr.match(/I:\s+(-?[\d.]+) LUFS/g);
  const peak = r.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/g);
  return { lufs: I ? Number(I.at(-1).match(/-?[\d.]+/)[0]) : null, peak: peak ? Number(peak.at(-1).match(/-?[\d.]+/)[0]) : null };
}

// trim：前後の無音を切る / lufs：長い音の大きさをそろえる（歓声 -18、BGM -20 くらい） / peak：短い音のいちばん大きい所（既定 -1dBFS）\n// loop：終わりと始まりをなめらかにつなぐ
// mono：効果音は1チャンネルで軽く / kbps：mp3 のビットレート
export async function post(inFile, outFile, { trim = false, lufs, peak, loop = false, mono, kbps, fadeOut } = {}) {
  await ensureDir(path.dirname(abs(outFile)));
  const filters = [];
  if (trim) filters.push('silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.005,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,areverse');
  if (lufs !== undefined || peak !== undefined) {
    // 3秒以上（BGM・歓声）は LUFS（人が感じる大きさ）でそろえる。
    // 短い音（打球など）は LUFS が測れない（0.4秒未満は測定の対象外）ので、いちばん大きい所（ピーク）でそろえる
    const tmp = abs(outFile) + '.measure.wav';
    ff(['-i', abs(inFile), ...(filters.length ? ['-af', filters.join(',')] : []), tmp]);
    const d = duration(tmp);
    if (d >= 3 && lufs !== undefined) filters.push(`loudnorm=I=${lufs}:TP=-1.0:LRA=11`);
    else filters.push(`volume=${((peak ?? -1) - levels(tmp).max).toFixed(2)}dB`);
    await fsp.rm(tmp, { force: true });
  }
  if (fadeOut) filters.push(`afade=t=out:st=0:d=${fadeOut}`);
  const tmpOut = abs(outFile) + '.tmp.wav';
  ff(['-i', abs(inFile), ...(filters.length ? ['-af', filters.join(',')] : []), '-ar', '44100', tmpOut]);
  if (loop) {
    // 最後の 0.5 秒と最初の 0.5 秒を重ねて（クロスフェード）、ループの継ぎ目のプツッをなくす
    const d = duration(tmpOut), x = Math.min(0.5, d / 4);
    const looped = abs(outFile) + '.loop.wav';
    ff(['-i', tmpOut, '-filter_complex',
      `[0:a]atrim=0:${x},asetpts=PTS-STARTPTS[head];[0:a]atrim=${x}:${d - x},asetpts=PTS-STARTPTS[body];[0:a]atrim=${d - x}:${d},asetpts=PTS-STARTPTS[tail];` +
      `[tail][head]acrossfade=d=${x}:c1=tri:c2=tri[seam];[body][seam]concat=n=2:v=0:a=1[out]`, '-map', '[out]', looped]);
    await fsp.rename(looped, tmpOut);
  }
  const ext = path.extname(outFile).toLowerCase();
  const enc = ext === '.ogg' ? ['-c:a', 'libvorbis', '-q:a', '5'] : ext === '.wav' ? [] : ['-c:a', 'libmp3lame', '-b:a', `${kbps || (mono ? 96 : 160)}k`];
  ff(['-i', tmpOut, ...(mono ? ['-ac', '1'] : []), ...enc, abs(outFile)]);
  await fsp.rm(tmpOut, { force: true });
  const L = loudness(outFile), V = levels(outFile);
  return { out: outFile, duration: +duration(outFile).toFixed(3), ...L, mean: V.mean, max: V.max };
}

// 1つの素材：variations の数だけ作る → raw に保存 → 後処理して out（special_hit0.mp3, special_hit1.mp3 …）
const rawName = (a, i) => abs(`assets/_raw/audio/${a.id}_${i}.mp3`);
const outName = (a, i, n) => (n > 1 ? abs(a.out).replace(/(\.\w+)$/, `${i}$1`) : abs(a.out));

export async function generateAsset(m, a, { dryRun = false, force = false } = {}) {
  const src = a.source.elevenlabs;
  const n = src.variations || 1;
  const req = a.kind === 'bgm' ? musicRequest(m, src) : sfxRequest(m, src);
  if (dryRun) { log.info(`[dry-run] ${a.id} ×${n}: POST ${BASE}${req.path}?${new URLSearchParams(req.query)}\n  ${JSON.stringify(req.body)}`); return { dryRun: true, req }; }
  const raws = [];
  for (let i = 0; i < n; i++) {
    const f = rawName(a, i);
    if (exists(f) && !force) { raws.push(f); continue; } // 作ったものは使い回す（クレジットの節約）
    log.step(`${a.id} を作る（${i + 1}/${n}）`);
    const buf = await post_(req);
    await ensureDir(path.dirname(f));
    await fsp.writeFile(f, buf);
    raws.push(f);
  }
  return { raws };
}
const post_ = (req) => request(req.path, req.query, req.body);

export async function processAsset(m, a) {
  const src = a.source?.elevenlabs || {};
  const n = src.variations || 1;
  const outs = [];
  for (let i = 0; i < n; i++) {
    const raw = rawName(a, i);
    if (!exists(raw)) continue;
    const o = outName(a, i, n);
    outs.push(await post(raw, o, { mono: a.kind === 'sfx', ...(a.post || {}) }));
  }
  // ゲームが読む一覧（assets/audio/manifest.json）：{ "special_hit": ["sfx/special_hit0.mp3", …] }
  const mf = abs('assets/audio/manifest.json');
  const all = await readJSON(mf, {});
  const keyName = a.id.split('.').slice(1).join('_');
  all[keyName] = outs.map((o) => path.relative(abs('assets/audio'), abs(o.out)).split(path.sep).join('/'));
  if (outs.length) await writeJSON(mf, all);
  // 出典：ElevenLabs で作った音（どの文で作ったか）
  const model = a.kind === 'bgm' ? (src.model || m.elevenlabs?.music_model || 'music_v1') : (src.model || m.elevenlabs?.sfx_model || 'eleven_text_to_sound_v2');
  for (const o of outs) {
    await addCredit({ file: rel(abs(o.out)), source: 'ElevenLabs で生成', url: 'https://elevenlabs.io/', author: '',
      license: 'ElevenLabs の利用規約（無料プランは elevenlabs.io の表記が必要）', note: `${model}「${src.text || src.prompt || ''}」` });
  }
  return outs;
}

export async function cli(args) {
  const [, sub, a1, a2] = args._;
  if (sub === 'post') {
    if (!a1 || !a2) throw new Error('使い方：pipe audio post <in> <out> [--trim] [--lufs -16] [--loop] [--mono] [--fade-out 秒]');
    const r = await post(a1, a2, { trim: !!args.trim, lufs: num(args.lufs), peak: num(args.peak), loop: !!args.loop, mono: !!args.mono, kbps: num(args.kbps), fadeOut: num(args['fade-out']) });
    log.ok(`${a1} → ${a2}  ${r.duration}秒  ${r.duration >= 0.4 ? `${r.lufs} LUFS  ` : ''}平均 ${r.mean} dB  ピーク ${r.max} dBFS`);
    return r;
  }
  if (sub === 'measure') { const L = loudness(a1), V = levels(a1); log.info(`${a1}: ${duration(a1).toFixed(2)}秒 ${L.lufs} LUFS  平均 ${V.mean} dB  ピーク ${V.max} dBFS`); return { ...L, ...V }; }
  const m = await loadManifest();
  if (sub === 'gen') {
    const ids = a1 ? args._.slice(2) : m.assets.filter((x) => x.source?.elevenlabs).map((x) => x.id);
    for (const id of ids) {
      const a = findAsset(m, id);
      await generateAsset(m, a, { dryRun: !!args['dry-run'], force: !!args.force });
      if (!args['dry-run']) for (const o of await processAsset(m, a)) log.ok(`${rel(abs(o.out))}  ${o.duration}秒  平均 ${o.mean} dB  ピーク ${o.max} dBFS`);
    }
    return;
  }
  throw new Error('使い方：pipe audio gen [素材id…] [--dry-run] | post <in> <out> … | measure <file>');
}
