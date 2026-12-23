// 設定（画質・音量・コーチ）
import { writeText } from '../storage.js';
import { CONFIG } from '../config.js';
import { setLookTier } from '../look.js';
import { initSound, sfx, getVolume, setVolume } from '../sound.js';
import { $ } from '../dom.js';
import { renderer, scene, post, stadium, light } from '../game/scene-setup.js';
import { G } from '../game/state.js';
import { showTip } from './hud.js';

// 画質（じどう・高・ふつう・軽い・なし）。「じどう」は、遅いと1段ずつ下がる
function buildQuality() {
  const st = post.state();
  const opts = [
    ['auto', st.choice === 'auto' ? `自動（${CONFIG.post.quality[st.tier].label}）` : '自動'],
    ...Object.entries(CONFIG.post.quality).map(([k, v]) => [k, v.label]),
  ];
  // この きかい で黒くなった画質には「くらくなる」と出す（押せば、もう一度ためせる）
  $('pickQuality').innerHTML = opts
    .map(
      ([k, l]) =>
        `<button data-q="${k}" class="${st.choice === k ? 'on' : ''}"${!st.available && CONFIG.post.quality[k]?.post ? ' disabled' : ''}>${l}${st.broken.includes(k) ? '<small>（暗くなる）</small>' : ''}</button>`,
    )
    .join('');
}

// コーチ ON/OFF（せってい）
export function buildSettings() {
  buildQuality();
  for (const b of $('pickCoach').querySelectorAll('[data-c]')) {
    b.classList.toggle('on', (b.dataset.c === 'on') === G.coach);
  }
  const v = getVolume();
  for (const [id, k] of [
    ['volMusic', 'music'],
    ['volSfx', 'sfx'],
  ]) {
    $(id).value = Math.round(v[k] * 100);
    $(`${id}N`).textContent = `${Math.round(v[k] * 100)}%`;
  }
}

// 画質ごとの細かさ（影・低い木・観客の動き）。「いちばん軽い」は古いタブレット用
let shadowsOn = true;
function applyDetail() {
  const q = CONFIG.post.quality[post.tier];
  const sh = q.shadows !== false;
  if (sh !== shadowsOn) {
    shadowsOn = sh;
    renderer.shadowMap.enabled = sh;
    scene.traverse((o) => {
      for (const m of [].concat(o.material || [])) m.needsUpdate = true;
    }); // 影のある・なしで、材質を作り直す
  }
  light?.shadowCap(q.shadowSize); // 画質ごとの 影の 絵の 大きさ（VS-1）
  setLookTier(post.tier); // VS-5：つやを 出す 画質か（?vs=1。js/look.js）
  scene.traverse((o) => {
    if (o.userData.liteHide) o.visible = !q.lite;
  });
  document.body.classList.toggle('lite', !!q.lite); // 画面のぼかし（CSS）もしない
  stadium.setLite(q.lite);
}

export function initSettingsScreen() {
  $('pickQuality').onclick = (e) => {
    const b = e.target.closest('[data-q]');
    if (b && !b.disabled) post.choose(b.dataset.q);
  };
  // おんがく・こうかおん（0〜100%。この端末に覚える）。こうかおん は、動かしたら打つ音で ためし に鳴らす
  for (const [id, k] of [
    ['volMusic', 'music'],
    ['volSfx', 'sfx'],
  ]) {
    $(id).step = CONFIG.sound.volumeStep;
    $(id).addEventListener('input', () => {
      initSound();
      setVolume(k, Number($(id).value) / 100);
      $(`${id}N`).textContent = `${$(id).value}%`;
    });
    if (k === 'sfx') $(id).addEventListener('change', () => sfx.hit(0.6, { kind: 'spin' }));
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
