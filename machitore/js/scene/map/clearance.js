// 山と木を置く前に、マス・線路・ランドマークに近すぎないかを調べる関数
const DEGREES_TO_RADIANS = 0.01745;

export function createClearance({ board, projection, scale, landTop }, landmarkSpots) {
  const railEnds = board.edges
    .filter((edge) => edge.type === 'rail')
    .map((edge) => [board.nodes[edge.a], board.nodes[edge.b]]);
  return {
    // distance は度。経度の差は、緯度に合わせて縮める
    isNearNode(lon, lat, distance) {
      const lonScale = Math.cos(lat * DEGREES_TO_RADIANS);
      return board.nodes.some((node) => Math.hypot((node.lon - lon) * lonScale, node.lat - lat) < distance);
    },
    // まちとまちを結ぶ直線からの距離（度）で調べる
    isNearRail: (lon, lat, distance) =>
      railEnds.some(([start, end]) => distanceToSegment(lon, lat, start, end) < distance),
    // distance は縮尺1のときの長さ
    isNearLandmark(lon, lat, distance) {
      const position = projection.pos(lon, lat, 0);
      return landmarkSpots.some((spot) => spot.frame.p.distanceTo(position) < distance * scale + landTop);
    },
  };
}

function distanceToSegment(lon, lat, start, end) {
  const deltaLon = end.lon - start.lon;
  const deltaLat = end.lat - start.lat;
  const lengthSquared = deltaLon * deltaLon + deltaLat * deltaLat || 1;
  const projected = ((lon - start.lon) * deltaLon + (lat - start.lat) * deltaLat) / lengthSquared;
  const t = Math.max(0, Math.min(1, projected));
  return Math.hypot(lon - start.lon - deltaLon * t, lat - start.lat - deltaLat * t);
}
