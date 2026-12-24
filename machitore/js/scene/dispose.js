// シーンの中の形・材質・テクスチャを GPU のメモリから消す。描画の部品は次の対戦でも使うので、残すと対戦のたびに増える

export function disposeObjects(root) {
  root.traverse((object) => {
    if (object.isSkinnedMesh) {
      // キャラの形と材質は次の対戦でも使い回す。骨の動きを入れたテクスチャは、駒ごとにある
      object.skeleton.dispose();
      return;
    }
    if (!object.isMesh && !object.isPoints) return;
    object.geometry.dispose();
    if (object.isInstancedMesh) object.dispose();
    for (const material of [object.material].flat()) disposeMaterial(material);
  });
}

// ShaderMaterial は、テクスチャを uniforms の中に持つ
function disposeMaterial(material) {
  const uniformValues = Object.values(material.uniforms ?? {}).map((uniform) => uniform.value);
  for (const texture of [material.map, ...uniformValues]) {
    if (texture?.isTexture) texture.dispose();
  }
  material.dispose();
}
