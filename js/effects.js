// 演出：ボールの軌跡、紙ふぶき、画面フラッシュ、カメラのゆれ
import * as THREE from 'three';

const COLORS = [0xff7a3d, 0xffd23f, 0x3dff8a, 0x4dd6ff, 0xff4d9a, 0xffffff];

export function createEffects(scene) {
  const N = 18;
  const trail = Array.from({ length: N }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(m);
    return m;
  });
  const hist = [];
  const conf = Array.from({ length: 80 }, () => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true }));
    m.visible = false;
    scene.add(m);
    return { m, v: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 };
  });
  let ci = 0, shake = 0, special = false;
  const flashEl = document.getElementById('flash');

  return {
    setSpecial(on) { special = on; },
    shake(a) { shake = Math.max(shake, a); },
    flash(color = '#fff') {
      flashEl.style.background = color;
      flashEl.className = '';
      void flashEl.offsetWidth;
      flashEl.className = 'show';
    },
    burst(pos, n = 50, speed = 1) {
      for (let i = 0; i < n; i++) {
        const c = conf[ci++ % conf.length];
        c.m.position.copy(pos).setY(Math.max(pos.y, 0.3));
        c.v.set((Math.random() - 0.5) * 7 * speed, (3 + Math.random() * 6) * speed, (Math.random() - 0.5) * 7 * speed);
        c.spin.set(Math.random() * 12, Math.random() * 12, Math.random() * 12);
        c.m.material.color.setHex(COLORS[i % COLORS.length]);
        c.m.material.opacity = 1;
        c.m.visible = true;
        c.life = 1.4;
      }
    },
    // 毎フレーム。カメラのゆれ量（x, y）を返す
    update(dt, ballPos, showTrail, color = 0xffffff) {
      hist.unshift(ballPos.clone());
      if (hist.length > N) hist.pop();
      trail.forEach((m, i) => {
        const p = hist[i];
        m.visible = showTrail && !!p;
        if (!m.visible) return;
        const k = 1 - i / N;
        m.position.copy(p);
        m.scale.setScalar((special ? 0.2 : 0.07) * k);
        m.material.color.setHex(special ? 0xffb020 : color);
        m.material.opacity = (special ? 0.85 : 0.45) * k;
      });
      for (const c of conf) {
        if (!c.m.visible) continue;
        c.life -= dt;
        c.v.y -= 9.8 * dt;
        c.v.multiplyScalar(1 - 1.5 * dt);
        c.m.position.addScaledVector(c.v, dt);
        c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; c.m.rotation.z += c.spin.z * dt;
        if (c.m.position.y < 0.02) { c.m.position.y = 0.02; c.v.set(0, 0, 0); }
        c.m.material.opacity = Math.min(1, c.life * 1.5);
        if (c.life <= 0) c.m.visible = false;
      }
      shake = Math.max(0, shake - dt * 0.8);
      return { x: (Math.random() - 0.5) * shake, y: (Math.random() - 0.5) * shake };
    },
  };
}
