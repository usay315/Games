// ゲームや道具のページを、手元のサーバーとブラウザで開くときの準備と片づけ
import { launch } from '../../pipeline/lib/shots.mjs';
import { startServer, routeCDN } from '../../pipeline/lib/server.mjs';

// サーバーとブラウザを用意して work({ browser, url }) を実行する。途中で失敗しても両方を閉じる
export async function withBrowser(work) {
  const { url, server } = await startServer();
  try {
    const browser = await launch();
    try {
      return await work({ browser, url });
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
  }
}

// three.js の CDN を手元のファイルで置きかえるページを開く。閉じるときは page.context().close()
export async function openPage(browser, contextOptions) {
  const context = await browser.newContext(contextOptions);
  await routeCDN(context);
  return context.newPage();
}
