// Tripo Studio（Web の画面）を自動で操作するレシピ ― 下書き（まだ動かない）
// ・この作業環境からは Tripo のページが見えないので、ボタンの場所（セレクタ）は未確認。
//   Mac をつないで `pipe browser record tripo-studio` で1回操作を記録すると、Claude がこのファイルを完成させる
// ・API（tools/pipeline/lib/tripo.mjs）が使えるなら、そちらが確実（画面の変更で壊れない）。
//   Web の画面の自動操作は、Tripo の利用規約で禁止されていないか先に確かめる
import { buildPayload } from '../lib/tripo.mjs';

export const meta = {
  title: 'Tripo Studio（画面の自動操作）',
  status: '下書き：セレクタ未確認',
  url: 'https://studio.tripo3d.ai/',
  loginUrl: 'https://studio.tripo3d.ai/',
  timeout: 60000,
  downloadTimeout: 20 * 60e3, // 生成を待つ
  accepts: (a) => a.kind === 'model' && a.source?.tripo,
};

export async function run({ page, asset, manifest, saveDownload, log }) {
  const { payload } = buildPayload(manifest, asset);
  await page.goto(meta.url);
  // TODO（記録してから埋める）：テキストから3D の画面を開く
  // await page.getByRole('tab', { name: /Text/i }).click();
  // TODO：プロンプトを入れる
  // await page.getByRole('textbox').fill(payload.prompt);
  // TODO：面の上限・低ポリなどの設定
  // TODO：生成ボタン → できるまで待つ → GLB でダウンロード
  // await saveDownload(() => page.getByRole('button', { name: /Download/i }).click(), { ext: '.glb' });
  throw new Error(`まだ下書き。Mac で「pipe browser record tripo-studio」を1回行うと完成できる（プロンプト：${payload.prompt?.slice(0, 40)}…）`);
}
