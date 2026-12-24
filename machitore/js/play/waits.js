// 演出の待ち時間。画面をさわると、待っている分をすべて飛ばして先へ進む
import { isBrief } from './speed-control.js';

// 演出を「みじかく」にしたときの待ち時間の割合
export const BRIEF_WAIT_RATE = 0.55;

export function createWaits({ stage, progress }) {
  const pending = new Set(); // 待っている pause を終わらせる関数

  // ms ミリ秒待つ。進む速さと演出の長さの設定で縮む
  function pause(ms) {
    if (progress.isDisposed) return Promise.resolve();
    return new Promise((resolve) => {
      const finish = () => {
        pending.delete(finish);
        resolve();
      };
      pending.add(finish);
      stage.wait(ms * (isBrief() ? BRIEF_WAIT_RATE : 1)).then(finish);
    });
  }

  function skip() {
    for (const finish of [...pending]) finish();
  }

  function skipOnTap(event) {
    if (!event.target.closest('button, .sheet')) skip();
  }
  document.addEventListener('pointerdown', skipOnTap);

  return {
    pause,
    skip,
    dispose: () => document.removeEventListener('pointerdown', skipOnTap),
  };
}
