#!/usr/bin/env node
// 素材パイプラインの入り口。使い方は node tools/pipeline/cli.mjs <コマンド> …（詳しくは tools/pipeline/README.md）
import { spawnSync } from 'node:child_process';
import { parseArgs, log } from './lib/util.mjs';

// プロキシの中（クラウドの作業環境など）では、Node の fetch は HTTPS_PROXY があるだけではプロキシを使わない。
// NODE_USE_ENV_PROXY=1 を付けて自分を起動しなおす
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_USE_ENV_PROXY: '1',
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --disable-warning=UNDICI-EHPA`,
    },
  });
  process.exit(r.status ?? 1);
}

const HELP = `
素材パイプライン（tools/pipeline）

  取る・探す
    polyhaven search hdris --cat outdoor,skies --q sunny [--html out.html]
    polyhaven get <id> [--res 2k] [--maps diff,nor_gl,rough] [--out dir] [--name 名前]
    polyhaven sky <id> [--name 名前]        色調整ずみの JPG を assets/_raw/sky/ に取る（背景の空の絵。ゲーム用の絵はマニフェストの kind: sky で build）
    polyhaven info <id>                      素材の情報（作者・分類など）を JSON で出す
  作る（API キーが要る。--dry-run で送る中身だけを見る）
    tripo balance [--raw]（残高） | tripo spend（使った量） | tripo gen <素材id> [--dry-run] [--max-spend N] [--force]（キャラは T ポーズの絵ができたら一度止まる）
    tripo sheet [素材id…] [--out file]（Studio に貼る用） | tripo status <task_id>
    tripo download <task_id> [dest]          できたモデルを取る（dest を省くと assets/_inbox/<task_id>.glb）
    audio gen [素材id…] [--dry-run] [--force]  ElevenLabs で効果音・BGM・声（せりふ）を作る（id を省くと全部。--force は元データがあっても作りなおす）
  音を整える（ffmpeg が要る）
    audio post <in> <out> [--trim] [--lufs -16] [--peak -1] [--loop | --loop best] [--mono] [--kbps 96] [--fade-out 秒] [--robot 1.08]
                                             無音を切る・音量をそろえる・ループ・終わりを小さくする。best は曲の中の同じに聞こえる2か所でつなぐ。robot はロボットの声
    audio measure <file>                     長さ・平均の音量・ピークを測る
  軽くする・調べる
    glb inspect <file.glb> [--json]
    glb optimize <in> <out> [--height 2.2] [--faces 8000] [--tex 512] [--format webp|jpeg|png|keep] [--compress draco|meshopt|none] [--roughness-min 0.5] [--metal-max 0.2] [--yaw 度] [--align long --top 0.01] [--no-ground] [--no-center] [--color-only] [--ktx2 [画質]]
                                             （--no-ground は足元を、--no-center は中心をそろえない）
    validate [素材id… | file.glb… [--contract prop] [--height 2.2]] [--json out.json]   決まり（ASSET_CONTRACT）に合っているか
    budget                                   画面全体の三角形・テクスチャの量の見積もり（budget.onScreen の組は同時に出る数だけ数える。ダウンロードは、最初に読む分と、選んだときに読む分（"load": "select"）を別の上限で見る）
  まとめて
    build [素材id…] [--batch 1] [--only fetch,generate,optimize,validate] [--dry-run] [--no-generate] [--force] [--max-spend N]   マニフェストどおりに全部
                                             （--batch はマニフェストの batches の番号。--max-spend は1回で使ってよい Tripo の量で、残高の単位（USD など）で書く。
                                             --no-generate は有料の生成をしない。--force は変更がなくても、軽量化・フォント・アイコンを作りなおす）
                                             フォント（kind: font）は、ゲームで使う文字だけに絞って woff2 にする。ゲームの文を変えたら build font.display
                                             アイコン（kind: icon）は、ロゴ（js/logo.js）をブラウザで撮って PNG にする。名前やロゴを変えたら build icon.app
    status                                   マニフェストの素材がどこまでできているか
  ブラウザの自動操作（API がないサービス用。Mac で）
    browser list | browser login <レシピ> | browser record <レシピ> | browser run <レシピ> [素材id…] [--headed] [--no-build]
                                             （--no-build は、受け取ったあとの build をしない）
  見る
    shots [--page index.html] [--preset game|lookdev|models|motion|studio|tour] [--query char=gaku] [--width 1280] [--height 720] [--scale 1] [--out dir]
                                             ブラウザを自動で動かして画面を撮る（game はタイトルから1ゲームまで、motion は動きのコマ割り）
                                             studio は動きスタジオ。足すべり（cm）の表 studio.md とコマ割りを作る（[--query chars=yu,rex,my_bear&hand=L]）
                                             tour は全画面の自動巡回（画面の大きさ6つ。[--only ipad-land,…] [--loops 8]）
    serve [--port 8080]                      手元確認用のサーバー（CDN が使えない所でも three.js を出す）
    perf [--quality light | high,light,lowest | all] [--size ipad-mini|ipad|phone|pc] [--secs 10] [--timeout 900] [--query ktx2=0]
                                             重さのベンチ。ゲームを ?bench=1 で開き、同じ試合（ユウ×ガク・ハード・晴れ）を自動で進めて、
                                             描画の回数・三角形・GPU のテクスチャの量を表にする（assets/_report/perf/<日時>/perf.md）。
                                             GPU のない環境の fps は参考にならない。実際の速さは iPad で index.html?bench=1（または ?perf=1）を開いて「コピー」
  調べる（遊びのバランス）
    balance [--suite chars,tower,floor,surv,cup,happen,lv,coins,ticket,gear,my] [--quick | --scale 0.5] [--jobs 3] [--skills beginner,normal,good]
                                             自動バランス監査。ゲームを ?sim=1 で早送りし、自分をボットが動かして本物の試合をする
                                             （キャラの強さ・タワー・サバイバル・トーナメント・ハプニング・なかよしレベル・コインとカプセル・へんしんチケット・ギア・マイせんしゅ）。
                                             assets/_report/balance/<日時>/balance.md に表と「気になる所」を書く
`;

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const routes = {
  polyhaven: () => import('./lib/polyhaven.mjs'),
  tripo: () => import('./lib/tripo.mjs'),
  audio: () => import('./lib/audio.mjs'),
  glb: () => import('./lib/glb.mjs'),
  validate: () => import('./lib/validate.mjs'),
  budget: () => import('./lib/budget.mjs'),
  build: () => import('./lib/build.mjs'),
  status: () => import('./lib/build.mjs'),
  shots: () => import('./lib/shots.mjs'),
  serve: () => import('./lib/server.mjs'),
  browser: () => import('./lib/browser.mjs'),
  balance: () => import('./lib/balance.mjs'),
  perf: () => import('./lib/perf.mjs'),
};
if (!cmd || args.help || !routes[cmd]) {
  console.log(HELP);
  process.exit(cmd && !routes[cmd] ? 1 : 0);
}
try {
  const mod = await routes[cmd]();
  await mod.cli(args);
} catch (e) {
  log.err(e.message);
  if (process.env.DEBUG) console.error(e);
  process.exit(1);
}
