// ゲームが止まったときの画面。途中まで保存してあるので、読みなおせば続きから遊べることを伝える
export function showErrorScreen(error) {
  console.error(error);
  document.querySelector('#boot')?.remove();
  const screen = document.createElement('div');
  screen.className = 'oops';
  screen.innerHTML = [
    '<div><h2>ごめんね、うまく うごかなかったよ</h2>',
    '<p>「やりなおす」を おすと、つづきから あそべます。</p>',
    '<button class="btn red big">やりなおす</button></div>',
  ].join('');
  screen.querySelector('button').onclick = () => location.reload();
  document.body.append(screen);
}
