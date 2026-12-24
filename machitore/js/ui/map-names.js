// 画面に出す地図の名前。map は、地図のデータの id（japan か world）
const NAMES = { japan: '日本', world: '{世界|せかい}' };
export const MAP_ICONS = { japan: '🗾', world: '🌍' };

export const mapName = (map) => NAMES[map];
export const mapNameWithIcon = (map) => `${MAP_ICONS[map]} ${NAMES[map]}`;

// segmentButtons に渡す選択肢
export const MAP_CHOICES = Object.keys(NAMES).map((map) => [map, mapNameWithIcon(map)]);
