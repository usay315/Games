// ランドマークを置く場所。まちのマスから、データの off（東と北への距離）だけ離す
export function createLandmarkSpots({ board, mapData, projection, scale, landTop }, nodeFrames) {
  const landmarks = (mapData.landmarks ?? []).filter((landmark) => board.towns[landmark.town]);
  return landmarks.map((landmark) => {
    const { node } = board.towns[landmark.town];
    const { p: townPosition, east, north } = nodeFrames[node];
    const [offsetEast, offsetNorth] = landmark.off;
    const { lon, lat } = projection.toLL(
      townPosition
        .clone()
        .addScaledVector(east, offsetEast * scale)
        .addScaledVector(north, offsetNorth * scale),
    );
    const height = landmark.on === 'sea' ? 0.05 : landTop;
    return { ...landmark, node, lon, lat, frame: projection.frame(lon, lat, height) };
  });
}
