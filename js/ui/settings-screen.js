// 設定の画面（画質・音量・コーチ）
import { writeText } from '../storage.js';
import { CONFIG } from '../config.js';
import { setLookTier } from '../look.js';
import { initSound, sfx, getVolume, setVolume } from '../sound.js';
import { $ } from '../dom.js';
import { renderer, scene, post, stadium, light } from '../game/scene-setup.js';
import { G } from '../game/state.js';
import { showTip } from './hud.js';

// 音量のつまみの id と、音の種類
const VOLUMES = [
  ['volMusic', 'music'],
  ['volSfx', 'sfx'],
];

// 画質のボタン。「自動」は、動きが遅いと1段ずつ下がる（js/post.js）
function buildQuality() {
  const st = post.state();
  const { quality } = CONFIG.post;
  const button = (key, label) => {
    const disabled = !st.available && quality[key]?.post ? ' disabled' : '';
    // この端末で画面が暗くなった画質には「暗くなる」と書く。押せば、もう一度試せる
    const broken = st.broken.includes(key) ? '<small>（暗くなる）</small>' : '';
    return `<button data-q="${key}" class="${st.choice === key ? 'on' : ''}"${disabled}>${label}${broken}</button>`;
  };
  $('pickQuality').innerHTML = [
    button('auto', st.choice === 'auto' ? `自動（${quality[st.tier].label}）` : '自動'),
    ...Object.entries(quality).map(([key, q]) => button(key, q.label)),
  ].join('');
}

// 設定の画面に、いまの値を表示する
export function buildSettings() {
  buildQuality();
  for (const b of $('pickCoach').querySelectorAll('[data-c]')) {
    b.classList.toggle('on', (b.dataset.c === 'on') === G.coach);
  }
  const volume = getVolume();
  for (const [id, kind] of VOLUMES) {
    const percent = Math.round(volume[kind] * 100);
    $(id).value = percent;
    $(`${id}N`).textContent = `${percent}%`;
  }
}

// 画質に合わせて、影・低い木・観客の動きを減らす。「一番軽い」は古いタブレット用
let shadowsOn = true;
function applyDetail() {
  const q = CONFIG.post.quality[post.tier];
  const shadows = q.shadows !== false;
  if (shadows !== shadowsOn) {
    shadowsOn = shadows;
    renderer.shadowMap.enabled = shadows;
    // 影のあり・なしはシェーダーに組みこまれるので、材質を作り直させる
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) m.needsUpdate = true;
    });
  }
  light?.shadowCap(q.shadowSize); // 影の画像の大きさの上限
  setLookTier(post.tier); // つやを出す画質かどうか
  scene.traverse((o) => {
    if (o.userData.liteHide) o.visible = !q.lite;
  });
  document.body.classList.toggle('lite', !!q.lite); // 画面のぼかし（CSS）も止める
  stadium.setLite(q.lite);
}

export function initSettingsScreen() {
  $('pickQuality').onclick = (e) => {
    const b = e.target.closest('[data-q]');
    if (b && !b.disabled) post.choose(b.dataset.q);
  };
  // 音量（0〜100%）。この端末に保存する。効果音は、つまみを離したときに打つ音を鳴らして確かめられる
  for (const [id, kind] of VOLUMES) {
    $(id).step = CONFIG.sound.volumeStep;
    $(id).addEventListener('input', () => {
      initSound();
      setVolume(kind, Number($(id).value) / 100);
      $(`${id}N`).textContent = `${$(id).value}%`;
    });
    if (kind === 'sfx') $(id).addEventListener('change', () => sfx.hit(0.6, { kind: 'spin' }));
  }
  $('pickCoach').onclick = (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    G.coach = b.dataset.c === 'on';
    writeText('tennis.coach', G.coach ? 'on' : 'off');
    buildSettings();
  };
  post.onChange((st, why) => {
    buildQuality();
    applyDetail();
    if (why === 'auto') showTip(`がしつ「${st.label}」に しました`, 'miss');
    if (why === 'broken') showTip(`画面が 暗いので がしつ「${st.label}」に しました`, 'miss');
  });
  buildQuality();
  applyDetail();
}
