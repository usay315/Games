// 音を作る。ElevenLabs の API で効果音・BGM・声を作り、ffmpeg で後処理する
// API の仕様は、公式 SDK（npm の @elevenlabs/elevenlabs-js 2.81.0）の型定義による。
// Suno は公式の API がなく、利用規約で自動操作を禁じているので使わない
import path from 'node:path';
import fsp from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import {
  abs,
  rel,
  log,
  secret,
  exists,
  ensureDir,
  loadManifest,
  findAsset,
  readJSON,
  writeJSON,
  num,
  addCredit,
} from './util.mjs';

const BASE = process.env.ELEVENLABS_BASE_URL || 'https://api.elevenlabs.io';

function key() {
  const k = secret('ELEVENLABS_API_KEY');
  if (!k) throw new Error('ELEVENLABS_API_KEY がない。.env.local に ELEVENLABS_API_KEY=… と書くか、環境変数で渡す');
  return k;
}

async function request(p, query, body) {
  const url = `${BASE}${p}?${new URLSearchParams(query)}`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'xi-api-key': key(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`ElevenLabs ${p}: HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  return Buffer.from(await r.arrayBuffer());
}

// 効果音のリクエスト。text は英語で書く。duration は 0.5〜30秒、influence は 0〜1。loop を付けるとつなぎ目のないループになる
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
// BGM のリクエスト。length_ms は 3000〜600000。instrumental を false にしない限り、歌なしになる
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

// 声（短いせりふ）のリクエスト。tts は読む文、voice は声の id（GET /v1/voices で調べる）、settings は stability や style など
// 効果音のモデルは言葉をはっきり発音できないので、せりふは声のモデルで作る
export function ttsRequest(m, src) {
  if (!src.voice) throw new Error('声の素材には voice（声の id）が要る');
  return {
    path: `/v1/text-to-speech/${encodeURIComponent(src.voice)}`,
    query: { output_format: m.elevenlabs?.output_format || 'mp3_44100_128' },
    body: {
      text: src.tts,
      model_id: src.model || m.elevenlabs?.tts_model || 'eleven_multilingual_v2',
      ...(src.settings ? { voice_settings: src.settings } : {}),
    },
  };
}
const requestOf = (m, a, src) =>
  a.kind === 'bgm' ? musicRequest(m, src) : src.tts ? ttsRequest(m, src) : sfxRequest(m, src);
const modelOf = (m, a, src) =>
  src.model ||
  (a.kind === 'bgm'
    ? m.elevenlabs?.music_model || 'music_v1'
    : src.tts
      ? m.elevenlabs?.tts_model || 'eleven_multilingual_v2'
      : m.elevenlabs?.sfx_model || 'eleven_text_to_sound_v2');

// ---------- 後処理（ffmpeg） ----------
function ff(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
  return r;
}
export function duration(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', abs(file)], {
    encoding: 'utf8',
  });
  return Number(r.stdout.trim());
}
// 平均の音量と最大の音量（dBFS）。短い音でも測れる
export function levels(file) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', abs(file), '-af', 'volumedetect', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const g = (k) => Number((r.stderr.match(new RegExp(`${k}:\\s+(-?[\\d.]+) dB`)) || [])[1]);
  return { mean: g('mean_volume'), max: g('max_volume') };
}
// 音の大きさ（LUFS）とピーク（dBFS）。0.4秒未満の音の LUFS は測れず、-70 になる
export function loudness(file) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', abs(file), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  const I = r.stderr.match(/I:\s+(-?[\d.]+) LUFS/g);
  const peak = r.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/g);
  return {
    lufs: I ? Number(I.at(-1).match(/-?[\d.]+/)[0]) : null,
    peak: peak ? Number(peak.at(-1).match(/-?[\d.]+/)[0]) : null,
  };
}

// ---------- 曲のループ ----------
// 曲をくり返しても拍がずれない区間（秒）を探す
// 曲の初めの近く（start）と終わりの近く（end）から、最も似て聞こえる2か所を選ぶ。start〜end だけをくり返せば、
// end の次に来る音と start の次の音がほぼ同じなので、拍も和音もつながる。
// 似ているかは、低音・中音・高音それぞれの大きさの変化で比べる。
//   x         1チャンネルの音（Float32Array）
//   sr        1秒のサンプル数。11025 くらいに下げて渡すと速い
//   win       比べる長さ（秒）
//   startMax  start を探す範囲（曲の初めからの秒数）
//   tail      end を探す範囲（曲の終わりからの秒数）
//   hop       音の大きさを測る間隔（サンプル数）
export function findLoop(x, sr, { win = 4, startMax = 6, tail = 16, hop = 256 } = {}) {
  const n = Math.floor(x.length / hop);
  const F = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const kl = 1 - Math.exp((-2 * Math.PI * 200) / sr);
  const kh = 1 - Math.exp((-2 * Math.PI * 2000) / sr);
  let lp = 0;
  let lp2 = 0;
  for (let f = 0; f < n; f++) {
    let el = 0;
    let em = 0;
    let eh = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) {
      lp += kl * (x[i] - lp);
      lp2 += kh * (x[i] - lp2);
      el += lp * lp;
      em += (lp2 - lp) ** 2;
      eh += (x[i] - lp2) ** 2;
    }
    F[0][f] = Math.log(1e-9 + el / hop);
    F[1][f] = Math.log(1e-9 + em / hop);
    F[2][f] = Math.log(1e-9 + eh / hop);
  }
  const W = Math.max(8, Math.round((win * sr) / hop));
  const corr = (a, b) => {
    // 3つの帯域の相関の平均（-1〜1）
    let s = 0;
    for (const B of F) {
      let ma = 0;
      let mb = 0;
      for (let i = 0; i < W; i++) {
        ma += B[a + i];
        mb += B[b + i];
      }
      ma /= W;
      mb /= W;
      let ab = 0;
      let aa = 0;
      let bb = 0;
      for (let i = 0; i < W; i++) {
        const p = B[a + i] - ma;
        const q = B[b + i] - mb;
        ab += p * q;
        aa += p * p;
        bb += q * q;
      }
      s += ab / Math.sqrt(aa * bb + 1e-12);
    }
    return s / 3;
  };
  const sMax = Math.min(Math.round((startMax * sr) / hop), n - 3 * W);
  const eMax = n - W;
  const eMin = Math.max(sMax + 2 * W, n - Math.round((tail * sr) / hop));
  let best = { score: -Infinity, s: 0, e: eMax };
  for (let s = 0; s <= sMax; s++) {
    for (let e = eMin; e <= eMax; e++) {
      const c = corr(s, e) + 1e-6 * (e - s); // 同じくらいなら長いほうを選ぶ
      if (c > best.score) best = { score: c, s, e };
    }
  }
  // 波形が重なる位置まで、end を前後 1 hop の範囲でずらす
  const N = Math.min(hop * 8, x.length - best.e * hop - hop);
  let bk = 0;
  let bc = -Infinity;
  for (let k = -hop; k <= hop; k++) {
    const e0 = best.e * hop + k;
    const s0 = best.s * hop;
    if (e0 < 0 || e0 + N > x.length) continue;
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < N; i++) {
      ab += x[s0 + i] * x[e0 + i];
      aa += x[s0 + i] ** 2;
      bb += x[e0 + i] ** 2;
    }
    const c = ab / Math.sqrt(aa * bb + 1e-12);
    if (c > bc) {
      bc = c;
      bk = k;
    }
  }
  return { start: (best.s * hop) / sr, end: (best.e * hop + bk) / sr, score: +best.score.toFixed(3) };
}

// 音を PCM（f32le）で読む
function readPCM(file, { sr = 44100, ch } = {}) {
  const args = [
    '-v',
    'error',
    '-i',
    abs(file),
    ...(ch ? ['-ac', String(ch)] : []),
    '-ar',
    String(sr),
    '-f',
    'f32le',
    '-',
  ];
  const r = spawnSync('ffmpeg', args, { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength / 4);
}
function channels(file) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels', '-of', 'csv=p=0', abs(file)],
    { encoding: 'utf8' },
  );
  return Number(r.stdout.trim()) || 1;
}

// wav を findLoop の区間だけに切る。初めの xf 秒は end の先の音から start の音へ混ぜながら移り、つなぎ目の雑音を消す
export function loopBest(file, opts = {}) {
  const ch = channels(file);
  const sr = 44100;
  const x = readPCM(file, { sr, ch });
  const mono = readPCM(file, { sr: 11025, ch: 1 });
  const L = findLoop(mono, 11025, opts);
  const s = Math.round(L.start * sr);
  const e = Math.round(L.end * sr);
  const xf = Math.min(Math.round((opts.xf ?? 0.03) * sr), Math.floor(x.length / ch - e - 1), e - s);
  const out = new Float32Array((e - s) * ch);
  for (let i = 0; i < e - s; i++) {
    for (let c = 0; c < ch; c++) {
      const a = x[(s + i) * ch + c];
      out[i * ch + c] = i < xf ? a * (i / xf) + x[(e + i) * ch + c] * (1 - i / xf) : a;
    }
  }
  const tmp = `${abs(file)}.best.wav`;
  const r = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(sr), '-ac', String(ch), '-i', 'pipe:0', tmp],
    { input: Buffer.from(out.buffer) },
  );
  if (r.status !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
  return { tmp, ...L };
}

// ロボットの声にする ffmpeg のフィルター。高さを k 倍にし（速さも上がる）、6ms と 11ms の短い反響で金属の筒のような響きを付ける
export function robotFilters(k = 1.08) {
  return [`asetrate=44100*${k}`, 'aresample=44100', 'aecho=0.8:0.6:6|11:0.32|0.22'];
}
// 後処理をして outFile に書く。outFile の拡張子で形式が決まる
//   trim     前後の無音を切る
//   lufs     3秒以上の音をそろえる大きさ。歓声は -18、BGM は -20 くらい
//   peak     短い音をそろえるピーク（dBFS）。省略すると -1
//   loop     true なら終わりと初めを重ねてつなぐ（ざわめきなど、拍のない音）。'best' なら findLoop の区間を使う（拍のある曲）
//   mono     1チャンネルにして軽くする。効果音で使う
//   kbps     mp3 のビットレート
//   fadeOut  終わりの何秒で小さくして消すか
//   robot    ロボットの声にする。数なら高さの倍率、true なら 1.08
export async function post(
  inFile,
  outFile,
  { trim = false, lufs, peak, loop = false, mono, kbps, fadeOut, robot } = {},
) {
  await ensureDir(path.dirname(abs(outFile)));
  const filters = [];
  if (robot) filters.push(...robotFilters(robot === true ? 1.08 : robot));
  if (trim) {
    filters.push(
      'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.005,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.02,areverse',
    );
  }
  if (lufs !== undefined || peak !== undefined) {
    // 3秒以上の音は、人が感じる大きさ（LUFS）でそろえる。短い音は LUFS を正しく測れないので、ピークでそろえる
    const tmp = `${abs(outFile)}.measure.wav`;
    ff(['-i', abs(inFile), ...(filters.length ? ['-af', filters.join(',')] : []), tmp]);
    const d = duration(tmp);
    if (d >= 3 && lufs !== undefined) filters.push(`loudnorm=I=${lufs}:TP=-1.0:LRA=11`);
    else filters.push(`volume=${((peak ?? -1) - levels(tmp).max).toFixed(2)}dB`);
    await fsp.rm(tmp, { force: true });
  }
  const tmpOut = `${abs(outFile)}.tmp.wav`;
  ff(['-i', abs(inFile), ...(filters.length ? ['-af', filters.join(',')] : []), '-ar', '44100', tmpOut]);
  let loopInfo = null;
  if (loop === 'best') {
    const r = loopBest(tmpOut);
    await fsp.rename(r.tmp, tmpOut);
    loopInfo = { start: +r.start.toFixed(3), end: +r.end.toFixed(3), score: r.score };
  } else if (loop) {
    // 終わりの 0.5秒と初めの 0.5秒をクロスフェードで重ね、継ぎ目の雑音を消す
    const d = duration(tmpOut);
    const x = Math.min(0.5, d / 4);
    const looped = `${abs(outFile)}.loop.wav`;
    ff([
      '-i',
      tmpOut,
      '-filter_complex',
      `[0:a]atrim=0:${x},asetpts=PTS-STARTPTS[head];[0:a]atrim=${x}:${d - x},asetpts=PTS-STARTPTS[body];[0:a]atrim=${d - x}:${d},asetpts=PTS-STARTPTS[tail];` +
        `[tail][head]acrossfade=d=${x}:c1=tri:c2=tri[seam];[body][seam]concat=n=2:v=0:a=1[out]`,
      '-map',
      '[out]',
      looped,
    ]);
    await fsp.rename(looped, tmpOut);
  }
  if (fadeOut) {
    // 無音を切ったりつないだりしたあとの長さから、小さくし始める時刻を決める
    const d = duration(tmpOut);
    const len = Math.min(fadeOut, d);
    const faded = `${abs(outFile)}.fade.wav`;
    ff(['-i', tmpOut, '-af', `afade=t=out:st=${d - len}:d=${len}`, faded]);
    await fsp.rename(faded, tmpOut);
  }
  const ext = path.extname(outFile).toLowerCase();
  const enc =
    ext === '.ogg'
      ? ['-c:a', 'libvorbis', '-q:a', '5']
      : ext === '.wav'
        ? []
        : ['-c:a', 'libmp3lame', '-b:a', `${kbps || (mono ? 96 : 160)}k`];
  ff(['-i', tmpOut, ...(mono ? ['-ac', '1'] : []), ...enc, abs(outFile)]);
  await fsp.rm(tmpOut, { force: true });
  const L = loudness(outFile);
  const V = levels(outFile);
  return {
    out: outFile,
    duration: +duration(outFile).toFixed(3),
    ...L,
    mean: V.mean,
    max: V.max,
    ...(loopInfo ? { loop: loopInfo } : {}),
  };
}

// 元データと書き出し先のファイル名。variations が2以上なら、書き出し先に番号が付く（special_hit0.mp3、special_hit1.mp3 …）
const rawName = (a, i) => abs(`assets/_raw/audio/${a.id}_${i}.mp3`);
const outName = (a, i, n) => (n > 1 ? abs(a.out).replace(/(\.\w+)$/, `${i}$1`) : abs(a.out));
// ゲームが読むファイルの一覧。budget と status で使う
export const outFiles = (a) => {
  const n = a.source?.elevenlabs?.variations || 1;
  return Array.from({ length: n }, (_, i) => outName(a, i, n));
};

// 音を variations の数だけ作り、元データを assets/_raw/audio/ に保存する
export async function generateAsset(m, a, { dryRun = false, force = false } = {}) {
  const src = a.source.elevenlabs;
  const n = src.variations || 1;
  const req = requestOf(m, a, src);
  if (dryRun) {
    log.info(
      `[dry-run] ${a.id} ×${n}: POST ${BASE}${req.path}?${new URLSearchParams(req.query)}\n  ${JSON.stringify(req.body)}`,
    );
    return { dryRun: true, req };
  }
  const raws = [];
  for (let i = 0; i < n; i++) {
    const f = rawName(a, i);
    // 作ったものは使い回し、クレジットを節約する
    if (exists(f) && !force) {
      raws.push(f);
      continue;
    }
    log.step(`${a.id} を作る（${i + 1}/${n}）`);
    const buf = await post_(req);
    await ensureDir(path.dirname(f));
    await fsp.writeFile(f, buf);
    raws.push(f);
  }
  return { raws };
}
const post_ = (req) => request(req.path, req.query, req.body);

// 元データを後処理して書き出し、ゲームが読む一覧と出典を更新する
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
  // ゲームが読む一覧。形は { "special_hit": ["sfx/special_hit0.mp3", …] }
  const mf = abs('assets/audio/manifest.json');
  const all = await readJSON(mf, {});
  const keyName = a.id.split('.').slice(1).join('_');
  all[keyName] = outs.map((o) => path.relative(abs('assets/audio'), abs(o.out)).split(path.sep).join('/'));
  if (outs.length) await writeJSON(mf, all);
  // どのモデルに、どの文を渡して作ったかを出典に残す
  const model = modelOf(m, a, src) + (src.tts && src.voiceName ? `・声 ${src.voiceName}` : '');
  for (const o of outs) {
    await addCredit({
      file: rel(abs(o.out)),
      source: 'ElevenLabs で生成',
      url: 'https://elevenlabs.io/',
      author: '',
      license: 'ElevenLabs の利用規約（無料プランは elevenlabs.io の表記が必要）',
      note: `${model}「${src.text || src.prompt || src.tts || ''}」`,
    });
  }
  return outs;
}

export async function cli(args) {
  const [, sub, a1, a2] = args._;
  if (sub === 'post') {
    if (!a1 || !a2) {
      throw new Error(
        '使い方：pipe audio post <in> <out> [--trim] [--lufs -16] [--peak -1] [--loop | --loop best] [--mono] [--kbps 96] [--fade-out 秒] [--robot 1.08]',
      );
    }
    const r = await post(a1, a2, {
      trim: !!args.trim,
      lufs: num(args.lufs),
      peak: num(args.peak),
      loop: args.loop === 'best' ? 'best' : !!args.loop,
      mono: !!args.mono,
      kbps: num(args.kbps),
      fadeOut: num(args['fade-out']),
      robot: args.robot === true ? true : num(args.robot),
    });
    log.ok(
      `${a1} → ${a2}  ${r.duration}秒  ${r.duration >= 0.4 ? `${r.lufs} LUFS  ` : ''}平均 ${r.mean} dB  ピーク ${r.max} dBFS${r.loop ? `  ループ ${r.loop.start}〜${r.loop.end}秒（似ている度合い ${r.loop.score}）` : ''}`,
    );
    return r;
  }
  if (sub === 'measure') {
    const L = loudness(a1);
    const V = levels(a1);
    log.info(`${a1}: ${duration(a1).toFixed(2)}秒 ${L.lufs} LUFS  平均 ${V.mean} dB  ピーク ${V.max} dBFS`);
    return { ...L, ...V };
  }
  const m = await loadManifest();
  if (sub === 'gen') {
    const ids = a1 ? args._.slice(2) : m.assets.filter((x) => x.source?.elevenlabs).map((x) => x.id);
    for (const id of ids) {
      const a = findAsset(m, id);
      await generateAsset(m, a, { dryRun: !!args['dry-run'], force: !!args.force });
      if (!args['dry-run']) {
        for (const o of await processAsset(m, a)) {
          log.ok(`${rel(abs(o.out))}  ${o.duration}秒  平均 ${o.mean} dB  ピーク ${o.max} dBFS`);
        }
      }
    }
    return;
  }
  throw new Error('使い方：pipe audio gen [素材id…] [--dry-run] [--force] | post <in> <out> … | measure <file>');
}
