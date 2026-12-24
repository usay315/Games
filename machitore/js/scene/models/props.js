// 小物：目的地の旗とお金の袋
import * as THREE from 'three';
import { GOLD } from '../palette.js';
import { cylinder, mergeParts, part, sphere, starGeometry } from '../shapes.js';

const BEAM_HEIGHT = 9;
// vHeight は、下の端が0、上の端が1
const BEAM_VERTEX_SHADER = `
varying float vHeight;
void main() {
  vHeight = position.y / ${BEAM_HEIGHT}.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const BEAM_FRAGMENT_SHADER = `
uniform vec3 uColor;
varying float vHeight;
void main() {
  float alpha = pow(1. - vHeight, 1.6) * .55;
  gl_FragColor = vec4(uColor * alpha, alpha);
}`;

const FLAG_Y = 3.65;
const STAR_X = 0.95;
// 旗の布の前後の位置。x は棒からの距離で、棒の所は動かない
const waveDepth = (x, time) => Math.sin(x * 2.6 - time * 5) * 0.13;

export function buildFlag(color = '#ff3d6e') {
  const pole = new THREE.Mesh(
    cylinder(0.07, 0.09, 4.4, 8).translate(0, 2.2, 0),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  const knob = new THREE.Mesh(sphere(0.2), new THREE.MeshLambertMaterial({ color: GOLD }));
  knob.position.y = 4.45;
  const clothGeometry = new THREE.PlaneGeometry(2.1, 1.25, 12, 1).translate(1.05, 0, 0);
  const cloth = new THREE.Mesh(clothGeometry, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  cloth.position.y = FLAG_Y;
  const star = new THREE.Mesh(starGeometry(0.36, 0.16, 0.08), new THREE.MeshLambertMaterial({ color: 0xffffff }));
  star.position.set(STAR_X, FLAG_Y, 0);
  const group = new THREE.Group().add(pole, knob, cloth, star, createBeam());

  const { position } = clothGeometry.attributes;
  return {
    group,
    // 旗をなびかせる。time は秒
    update(time) {
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        position.setZ(i, waveDepth(x, time) * x);
      }
      position.needsUpdate = true;
      star.position.z = waveDepth(STAR_X, time);
    },
  };
}

// 遠くからでも目的地が分かる、光の柱
function createBeam() {
  return new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.35, BEAM_HEIGHT, 24, 1, true).translate(0, BEAM_HEIGHT / 2, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(GOLD) } },
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
    }),
  );
}

const BAG_LEATHER = '#d99a4a';
export const moneyBagGeometry = () =>
  mergeParts([
    part(sphere(0.42, 10, 8), BAG_LEATHER, 0, 0.36, 0, { s: [1, 0.92, 1] }),
    part(cylinder(0.12, 0.2, 0.18, 8), BAG_LEATHER, 0, 0.78, 0),
    part(new THREE.TorusGeometry(0.15, 0.05, 6, 12), '#ff6b5e', 0, 0.72, 0, { rx: Math.PI / 2 }),
    part(cylinder(0.2, 0.2, 0.05, 12), GOLD, 0, 0.4, 0.4, { rx: Math.PI / 2 }),
  ]);
