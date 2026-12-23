#!/usr/bin/env node
// 素材パイプラインの入り口。使い方：node tools/pipeline/cli.mjs <コマンド> …（くわしくは tools/pipeline/README.md）
import { spawnSync } from 'node:child_process';
import { parseArgs, log } from './lib/util.mjs';

// プロキシの中（クラウドの作業環境など）では、Node の fetch はそのままだと HTTPS_PROXY を使わない。
// NODE_USE_ENV_PROXY=1 を付けて自分を起動し直す（Mac で直接動かすときは何もしない）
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
    polyhaven sky <id> [--name 名前]        色調整ずみの JPG を assets/_raw/sky/ に（背景の空の絵。ゲーム用はマニフェストの kind: sky で build）
  作る（APIキーが要る。--dry-run で送る中身だけ見る）
    tripo balance | tripo spend（使った量） | tripo gen <素材id> [--dry-run] [--max-spend N] [--force]（キャラは T ポーズの絵ができたら一度止まる）
    tripo sheet [素材id…]（Studio に貼る用） | tripo status <task_id>
    audio gen <素材id> [--dry-run]           ElevenLabs で効果音・BGM・声（せりふ）を作る
    audio post <in> <out> [--lufs -16] [--loop | --loop best] [--trim] [--robot 1.08]  音の後処理（無音を切る・音量をそろえる・ループ。best：曲の中の同じに聞こえる2か所でつなぐ。robot：ロボットの声）
  軽くする・調べる
    glb inspect <file.glb>
    glb optimize <in> <out> [--height 2.2] [--faces 8000] [--tex 512] [--compress draco|meshopt|none] [--roughness-min 0.5] [--metal-max 0.2] [--yaw 度] [--align long --top 0.01] [--color-only] [--ktx2 [画質]]
    validate [素材id… | file.glb…]          決まり（ASSET_CONTRACT）に合っているか
    budget                                   画面全体の三角形・テクスチャの量の見積もり（budget.onScreen の組は同時に出る数だけ。ダウンロードは、はじめに読む ぶん と "load": "select" の えらぶと読む ぶん を べつの 上限で）
  まとめて
    build [素材id…] [--batch 1] [--only fetch,optimize,validate] [--dry-run] [--max-spend N]   マニフェストどおりに全部
                                             （--batch：manifest の batches の順番。--max-spend：1回で使ってよい Tripo の量。残高の単位（USD など）で）
                                             フォント（kind: font）：ゲームで使う文字だけにしぼって woff2 に。ゲームの文を変えたら build font.display
                                             アイコン（kind: icon）：ロゴ（js/logo.js）をブラウザで撮って PNG に。名前・ロゴを変えたら build icon.app
    status                                   マニフェストの素材がどこまでできているか
  ブラウザの自動操作（API がないサービス用。Mac で）
    browser list | browser login <レシピ> | browser record <レシピ> | browser run <レシピ> [素材id…] [--headed]
  見る
    shots [--page index.html] [--preset game|lookdev|models|motion|studio|tour] [--query char=gaku] [--out dir]
                                             ブラウザを自動で動かして画面を撮る（game＝タイトル→メニュー→1ゲーム、motion＝動きのシート：コマ割り）
                                             studio＝動きスタジオ：足すべり（cm）の 表 studio.md と コマ割り（[--query chars=yu,rex,my_bear&hand=L]）
                                             tour＝全画面の 自動巡回（画面の 大きさ 6つ。[--only ipad-land,…] [--loops 8]）
    serve [--port 8080]                      手元確認用のサーバー（CDN が使えない所でも three.js を出す）
    perf [--quality light | high,light,lowest | all] [--size ipad-mini|ipad|phone|pc] [--secs 10] [--query ktx2=0]
                                             重さの ベンチ：ゲームを ?bench=1 で 開き、おなじ 試合（ユウ×ガク・ハード・晴れ）を 自動で 回して
                                             描く 回数・三角形・GPU の 絵の 量を 表に（assets/_report/perf/<日時>/perf.md）。
                                             fps は ここでは 参考に ならない：iPad で index.html?bench=1（または ?perf=1）を 開いて「コピー」
  調べる（遊びの バランス）
    balance [--suite chars,tower,floor,surv,cup,happen,lv,coins,ticket,gear,my] [--quick | --scale 0.5] [--jobs 3] [--skills beginner,normal,good]
                                             自動バランス監査：ゲームを ?sim=1 で 早送りして「自動の 自分」が 本物の 試合を する
                                             （キャラの 強さ・タワーの かべ・サバイバル・トーナメント・ハプニング・なかよし Lv・コインと カプセル・へんしんチケット・ギア）。
                                             assets/_report/balance/<日時>/balance.md に 表と「気になる所」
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
