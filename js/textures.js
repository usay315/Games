// いくつかの場面で共通に使う、canvas で描いた絵
import * as THREE from 'three';
import { cssColor } from './util.js';

const FONT = '"Dela Gothic One", "Hiragino Maru Gothic ProN", sans-serif';

function drawTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  return new THREE.CanvasTexture(canvas);
}

// ふちのぼやけた丸の絵。光、粒、影に使う。
// stops は [中心からの割合（0〜1）, 濃さ（0〜1）] を中心から順に並べる。rgb は色、size は1辺の画素数。
// srgb を true にすると、色の絵として扱う（明るさが少し変わる）
export function softDotTexture(stops, { size = 64, rgb = '255,255,255', srgb = false } = {}) {
  const half = size / 2;
  const texture = drawTexture(size, size, (g) => {
    const fill = g.createRadialGradient(half, half, 0, half, half, half);
    for (const [at, alpha] of stops) fill.addColorStop(at, `rgba(${rgb},${alpha})`);
    g.fillStyle = fill;
    g.fillRect(0, 0, size, size);
  });
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// コートに置く印の、色ちがいの輪が重なった丸。rings は外側から [半径（0〜1）, 色] を並べる。
// どの色のコートでも見えるように、いちばん外に薄い影をつける
export function ringsTexture(rings) {
  const texture = drawTexture(256, 256, (g) => {
    for (const [r, color] of [[1, 'rgba(20,24,40,.45)'], ...rings]) {
      g.beginPath();
      g.arc(128, 128, r * 126, 0, Math.PI * 2);
      g.fillStyle = color;
      g.fill();
    }
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// 印を囲む光の壁の透け方。下が濃く、上へいくほど透ける。
// 手前から見るとコートの印は平たい楕円に見えるので、壁の高さで場所をわかりやすくする
let fadeUp = null;
export function fadeUpTexture() {
  fadeUp ??= drawTexture(4, 64, (g) => {
    // alphaMap は絵の明るさ（緑の値）を不透明度として使う
    const fill = g.createLinearGradient(0, 0, 0, 64);
    fill.addColorStop(0, '#000000');
    fill.addColorStop(1, '#ffffff');
    g.fillStyle = fill;
    g.fillRect(0, 0, 4, 64);
  });
  return fadeUp;
}

// 印の上に浮かぶ文字。フォントが読みこまれる前にも一度描き、読みこみのあとで描きなおす
export function labelTexture(text, color, width, fontSize) {
  const font = `400 ${fontSize}px ${FONT}`;
  const draw = (g) => {
    g.clearRect(0, 0, width, 128);
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(15,20,40,.85)';
    g.strokeText(text, width / 2, 68);
    g.fillStyle = cssColor(color);
    g.fillText(text, width / 2, 68);
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillText(text, width / 2, 64);
  };
  const texture = drawTexture(width, 128, draw);
  texture.colorSpace = THREE.SRGBColorSpace;
  document.fonts
    ?.load(font)
    .then(() => {
      draw(texture.image.getContext('2d'));
      texture.needsUpdate = true;
    })
    .catch(() => {});
  return texture;
}
