// 地図のシェーダー。球の地図（世界）では SPHERE を定義して、平らな地図（日本）と計算を分ける

export const shaderDefines = (sphere) => (sphere ? { SPHERE: '' } : {});

// 0〜1 の、なめらかなむら。海の波と陸の色むらに使う
const NOISE = `
float hash3(vec3 cell) {
  return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}
float noise3(vec3 p) {
  vec3 cell = floor(p);
  vec3 f = fract(p);
  f = f * f * (3. - 2. * f);
  float lower = mix(
    mix(hash3(cell), hash3(cell + vec3(1, 0, 0)), f.x),
    mix(hash3(cell + vec3(0, 1, 0)), hash3(cell + vec3(1, 1, 0)), f.x),
    f.y);
  float upper = mix(
    mix(hash3(cell + vec3(0, 0, 1)), hash3(cell + vec3(1, 0, 1)), f.x),
    mix(hash3(cell + vec3(0, 1, 1)), hash3(cell + vec3(1, 1, 1)), f.x),
    f.y);
  return mix(lower, upper, f.z);
}`;

// ---------- 陸：MeshLambertMaterial のシェーダーの一部を、キーの行から値へ置きかえる ----------
export const LAND_VERTEX_PATCH = {
  '#include <common>': `#include <common>
attribute float aLatitude;
varying float vLatitude;
varying vec3 vMapPosition;`,
  '#include <begin_vertex>': `#include <begin_vertex>
vLatitude = aLatitude;
vMapPosition = position;`,
};
// 色むらで境目をぼかしながら、緯度に合わせて紅葉と雪の色を重ねる。polar は一年中雪のある所
export const LAND_FRAGMENT_PATCH = {
  '#include <common>': `#include <common>
varying float vLatitude;
varying vec3 vMapPosition;
uniform float uSnowNorth, uSnowSouth, uAutumnNorth, uAutumnSouth;
${NOISE}`,
  '#include <color_fragment>': `#include <color_fragment>
#ifdef SPHERE
  float mottle = noise3(vMapPosition * .9) * .65 + noise3(vMapPosition * 2.6) * .35;
  float north = smoothstep(34., 50., vLatitude + (mottle - .5) * 14.);
  float south = smoothstep(34., 48., -vLatitude + (mottle - .5) * 14.);
  float polar = smoothstep(62., 72., abs(vLatitude) + (mottle - .5) * 10.);
#else
  float mottle = noise3(vMapPosition * .35) * .65 + noise3(vMapPosition * 1.3) * .35;
  float north = smoothstep(34.6, 38.6, vLatitude + (mottle - .5) * 2.6);
  float south = 0.;
  float polar = 0.;
#endif
  diffuseColor.rgb *= .93 + mottle * .15;
  float autumn = clamp(uAutumnNorth * step(0., vLatitude) + uAutumnSouth * step(vLatitude, 0.), 0., 1.);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, .94, .76), autumn * .7);
  float snow = clamp(max(polar * .85, max(uSnowNorth * north, uSnowSouth * south)), 0., .9);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.97, .985, 1.), snow);`,
};

// ---------- 海 ----------
export const SEA_VERTEX_SHADER = `
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vToCamera;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.);
  vPosition = worldPosition.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vToCamera = normalize(cameraPosition - worldPosition.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`;
// 球では縁を明るくし、平らな海では遠くを空の色に溶かす
export const SEA_FRAGMENT_SHADER = `
varying vec3 vPosition;
varying vec3 vNormal;
varying vec3 vToCamera;
uniform float uTime, uFar;
uniform vec3 uDeepColor, uShallowColor, uHorizonColor, uCameraPosition;
${NOISE}
void main() {
  float swell = noise3(vPosition * .12 + uTime * .05);
  float wave = noise3(vPosition * .55 + vec3(uTime * .18, 0., uTime * .12));
  float sparkle = noise3(vPosition * 1.5 - uTime * .3);
  vec3 color = mix(uDeepColor, uShallowColor, swell * .7 + wave * .25);
  float waveLine = smoothstep(.62, .66, wave) * smoothstep(.74, .68, wave);
  color += waveLine * .10 + smoothstep(.86, .93, sparkle) * .13;
#ifdef SPHERE
  float rim = pow(1. - max(0., dot(vNormal, vToCamera)), 2.6);
  color = mix(color, vec3(.62, .88, 1.), rim * .85);
#else
  float distanceFromCamera = distance(vPosition.xz, uCameraPosition.xz);
  color = mix(color, uHorizonColor, smoothstep(uFar * .55, uFar * 1.25, distanceFromCamera));
#endif
  gl_FragColor = vec4(color, 1.);
  #include <colorspace_fragment>
}`;

// ---------- 地球のまわりの大気の光 ----------
export const ATMOSPHERE_VERTEX_SHADER = `
varying vec3 vNormal;
varying vec3 vToCamera;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vec4 viewPosition = modelViewMatrix * vec4(position, 1.);
  vToCamera = normalize(-viewPosition.xyz);
  gl_Position = projectionMatrix * viewPosition;
}`;
export const ATMOSPHERE_FRAGMENT_SHADER = `
varying vec3 vNormal;
varying vec3 vToCamera;
void main() {
  float glow = pow(max(0., dot(-vNormal, vToCamera)), 3.2);
  gl_FragColor = vec4(vec3(.45, .8, 1.) * glow * 1.5, glow);
}`;

// ---------- まちの名札：いつもカメラを向く板 ----------
// 遠いほど大きくして、画面での大きさをそろえる。球では、裏側にあるまちの名札を消す
export const LABEL_VERTEX_SHADER = `
attribute vec3 iPosition, iUp;
attribute vec2 iUv;
attribute float iVisible;
uniform vec2 uCellSize;
uniform float uMapScale, uZoom, uAspect;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vUv = iUv + uv * uCellSize;
  vec4 viewPosition = viewMatrix * vec4(iPosition, 1.);
  vec3 viewUp = normalize((viewMatrix * vec4(iUp, 0.)).xyz);
  float facing = dot(normalize(cameraPosition - iPosition), iUp);
#ifdef SPHERE
  vAlpha = iVisible * smoothstep(.12, .3, facing);
#else
  vAlpha = iVisible * smoothstep(-1., -.9, facing);
#endif
  float size = clamp(-viewPosition.z * .026, .82 * uMapScale, 6.) * uZoom * iVisible;
  viewPosition.xyz += viewUp * uMapScale * -1.5;
  viewPosition.xy += position.xy * vec2(uAspect, 1.) * size - vec2(0., size * .55);
  gl_Position = projectionMatrix * viewPosition;
}`;
export const LABEL_FRAGMENT_SHADER = `
uniform sampler2D uAtlas;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 texel = texture2D(uAtlas, vUv);
  if (texel.a * vAlpha < .02) discard;
  gl_FragColor = vec4(texel.rgb, texel.a * vAlpha);
  #include <colorspace_fragment>
}`;
