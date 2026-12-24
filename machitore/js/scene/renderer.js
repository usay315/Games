// 描画の本体（WebGLRenderer）。遊びなおしても同じものを使い回す
import * as THREE from 'three';

// ?q=low を付けると、影と輪郭のなめらかさをなくして軽くする（検査用）
const isLowQuality = new URLSearchParams(location.search).get('q') === 'low';

let shared = null;

export function getRenderer(canvas) {
  shared ??= createRenderer(canvas);
  return { renderer: shared, low: isLowQuality };
}

function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isLowQuality,
    powerPreference: 'high-performance',
  });
  renderer.autoClear = false;
  renderer.shadowMap.enabled = !isLowQuality;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 影を描きなおすフレームは、lighting.js が決める
  renderer.shadowMap.autoUpdate = false;
  // 1フレームに何回か描くので、描画の回数は自分で 0 に戻し、影とさいころの分も合わせて数える
  renderer.info.autoReset = false;
  return renderer;
}
