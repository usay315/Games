// 動作確認用のレシピ：手元の「にせの生成サイト」（test/fixtures/fake-studio.html）を操作する
// ・入力 → 生成ボタン → 待つ → ダウンロード → 素材idの名前で受け取る → build、の流れが正しく動くかを確かめる
import { buildPayload } from '../lib/tripo.mjs';

export const meta = {
  title: 'にせの生成サイト（仕組みの動作確認用）',
  status: '動作確認ずみ',
  get url() {
    return process.env.FAKE_STUDIO_URL || 'http://127.0.0.1:8080/tools/pipeline/test/fixtures/fake-studio.html';
  },
  accepts: () => false,
};

export async function run({ page, asset, manifest, saveDownload }) {
  const { payload } = buildPayload(manifest, asset);
  await page.goto(meta.url);
  await page.getByLabel('prompt').fill(payload.prompt);
  await page.getByLabel('face limit').fill(String(payload.face_limit || 5000));
  await page.getByRole('button', { name: 'Generate' }).click();
  await page.getByText('Done').waitFor();
  await saveDownload(() => page.getByRole('link', { name: 'Download GLB' }).click(), { ext: '.glb' });
}
