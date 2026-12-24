// まちトレ！の画面を自動で操作して回り、撮影と検査をする。問題があれば終了コードは1
// 調べるのは、画面の外に出たボタン、重なり、小さいボタン、切れた文字、ふりがなのない漢字、エラー、描く回数と三角形の数
//
// 使い方：node tools/machitore/tour.mjs [引数]
//   --part a,b     回る部分。省略すると全部
//     a  初めの画面、準備、ずかん、クイズの練習、決算、結果
//     b  つづきの一覧、ずかんの全部のタブ、自分で作る駅、準備の画面
//     c  カプセル屋、天気の予報、カプセルの使い道、出来事のカード、「みんなで」
//     d  初めての練習を、始めから終わりまで
//     e  きっぷ、クイズ大会、じゃんけん、スタンプ、宝物、けっせん
//     f  白地図、空港、温泉、西日本だけの盤
//     g  店の話、旅のしおりと白地図の紙、「本当に行った！」、初めて遊ぶ人への案内
//     h  自由研究ノート、遊びの記録、速さの計測、画質
//   --only ipad-land,phone-port  画面の大きさ。省略すると6つ全部（tools/pipeline/lib/tour.mjs の VIEWPORTS）
//   --map japan|world            地図。省略すると、画面の大きさごとに日本と世界を交互に使う
//   --out フォルダ               絵と tour.md の出力先。省略すると assets/_report/machitore
import path from 'node:path';
import fs from 'node:fs';
import { VIEWPORTS } from '../pipeline/lib/tour.mjs';
import { list, parseArgs } from '../pipeline/lib/util.mjs';
import { withBrowser } from './lib/browser.mjs';
import { ROOT } from './lib/files.mjs';
import { mapById } from './lib/maps.mjs';
import { openTourPage } from './lib/tour-page.mjs';
import { TOUR_PARTS } from './lib/tour-parts/index.mjs';
import { createReport } from './lib/tour-report.mjs';

// 同時に開くページの数。3Dを CPU で描くので、増やすと待ち時間の上限に間に合わなくなる
const PARALLEL_PAGES = 2;

const args = parseArgs(process.argv.slice(2));
const outDir = path.resolve(args.out ?? path.join(ROOT, 'assets/_report/machitore'));

function chooseFrom(label, chosen, available) {
  const unknown = chosen.find((name) => !available.includes(name));
  if (unknown) throw new Error(`${label}は ${available.join('・')} のどれか：${unknown}`);
  return chosen;
}

function listJobs() {
  const partKeys = chooseFrom('--part ', list(args.part, Object.keys(TOUR_PARTS)), Object.keys(TOUR_PARTS));
  const viewportIds = VIEWPORTS.map((viewport) => viewport.id);
  const chosenIds = chooseFrom('--only ', list(args.only, viewportIds), viewportIds);
  if (args.map) mapById(args.map);
  return partKeys.flatMap((partKey) =>
    VIEWPORTS.filter((viewport) => chosenIds.includes(viewport.id)).map((viewport) => ({
      partKey,
      viewport,
      mapId: args.map ?? (VIEWPORTS.indexOf(viewport) % 2 === 0 ? 'japan' : 'world'),
    })),
  );
}

async function visit(session, { partKey, viewport, mapId }) {
  const { run, storage } = TOUR_PARTS[partKey];
  const tour = await openTourPage(session, { viewport, mapId, outDir, storage });
  try {
    await run(tour);
  } catch (error) {
    tour.addError(String(error.message).split('\n')[0]);
    await tour.shotFailure(partKey);
  }
  return { viewport, partKey, ...(await tour.finish()) };
}

// 仕事を順に取り出しながら並行に進める。結果は jobs と同じ順に並べる
async function visitAll(session, jobs) {
  const results = [];
  let nextIndex = 0;
  const work = async () => {
    while (nextIndex < jobs.length) {
      const index = nextIndex++;
      results[index] = await visit(session, jobs[index]);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_PAGES }, work));
  return results;
}

const startedAt = Date.now();
const jobs = listJobs();
fs.mkdirSync(outDir, { recursive: true });
const results = await withBrowser((session) => visitAll(session, jobs));
const { markdown, problemCount } = createReport(results);
fs.writeFileSync(path.join(outDir, 'tour.md'), markdown);
console.log(markdown);
const seconds = Math.round((Date.now() - startedAt) / 1000);
console.log(`${problemCount ? `問題 ${problemCount}件` : '問題なし'}（${seconds}秒）${path.relative(ROOT, outDir)}`);
process.exit(problemCount ? 1 : 0);
