// 行き先を選ぶ画面（日本、世界、地方だけ）と、地方を選ぶ画面
import { mapNameWithIcon } from '../map-names.js';
import { handleClicks, loadMapData, showScreen, topBar } from './screen-base.js';
import { showSetup } from './setup.js';

const MAP_CARDS = [
  {
    choice: 'japan',
    icon: '🗾',
    name: '日本を めぐる',
    text: '47の {都道府県|とどうふけん}と 155の まち。{名物|めいぶつ}の お店を 買って、日本一の まちづくり。',
    badge: '<span class="badge tagr">はじめて なら ここ</span>',
  },
  {
    choice: 'world',
    icon: '🌍',
    name: '{世界|せかい}を めぐる',
    text: '{地球|ちきゅう}を くるくる 回して、68の 国と 126の まちへ。{国旗|こっき}や あいさつも 出てくる。',
    badge: '',
  },
  {
    choice: 'part',
    icon: '🧩',
    name: '地方だけで {遊|あそ}ぶ',
    text: 'せまい 地図だから、早く {着|つ}く。<b>みじかい 時間</b>で {遊|あそ}びたい ときに。',
    badge: '',
  },
];

// 地方だけで遊ぶときの組み合わせ。regions は地図のデータの地方の id
const REGION_GROUPS = {
  japan: [
    {
      regions: ['hokkaido', 'tohoku', 'kanto', 'chubu'],
      name: '{東日本|ひがしにほん}（{北海道|ほっかいどう}〜{中部|ちゅうぶ}）',
    },
    {
      regions: ['kinki', 'chugoku', 'shikoku', 'kyushu'],
      name: '{西日本|にしにほん}（{近畿|きんき}〜{沖縄|おきなわ}）',
    },
    { regions: ['hokkaido', 'tohoku'], name: '{北海道|ほっかいどう}・{東北|とうほく}' },
    { regions: ['kanto', 'chubu'], name: '{関東|かんとう}・{中部|ちゅうぶ}' },
    { regions: ['kinki', 'chugoku', 'shikoku'], name: '{近畿|きんき}・{中国|ちゅうごく}・{四国|しこく}' },
    { regions: ['kyushu'], name: '{九州|きゅうしゅう}・{沖縄|おきなわ}' },
  ],
  world: [
    { regions: ['asia', 'oceania'], name: 'アジア・オセアニア' },
    { regions: ['europe', 'africa'], name: 'ヨーロッパ・アフリカ' },
    { regions: ['namerica', 'samerica'], name: '南北アメリカ' },
  ],
};

const mapCard = ({ choice, icon, name, text, badge }) =>
  `<button class="card" data-m="${choice}"><span class="bigE">${icon}</span><h2>${name}</h2><p>${text}</p>${badge}</button>`;

export function showMapSelect(go) {
  const screen = showScreen(
    `${topBar('どこを たびする？')}<div class="cards">${MAP_CARDS.map(mapCard).join('')}</div>`,
    'solid mode',
  );
  handleClicks(screen, {
    '[data-go]': () => go('title'),
    '[data-m="part"]': () => showRegionSelect(go),
    '[data-m]': (button) => showSetup(go, { map: button.dataset.m }),
  });
}

function townCountOf(mapData, regions) {
  const regionOf = (town) => mapData.areas.find((area) => area.id === town.area).region;
  return mapData.towns.filter((town) => regions.includes(regionOf(town))).length;
}

function regionGroupButton(mapData, { regions, name }) {
  const color = mapData.regions.find((region) => regions.includes(region.id))?.color || '#fff';
  const label = name.replace(/・/g, '・<wbr>');
  const count = `<small>まち ${townCountOf(mapData, regions)}</small>`;
  return `<button data-m="${mapData.id}" data-r="${regions.join(',')}" style="background:${color}">${label}${count}</button>`;
}

async function showRegionSelect(go) {
  const maps = await Promise.all([loadMapData('japan'), loadMapData('world')]);
  const sections = maps.map((mapData) => {
    const buttons = REGION_GROUPS[mapData.id].map((group) => regionGroupButton(mapData, group)).join('');
    return `<h2 style="margin:.4em 0">${mapNameWithIcon(mapData.id)}</h2><div class="regs" style="width:100%;max-width:64em">${buttons}</div>`;
  });
  const screen = showScreen(`${topBar('どの 地方で {遊|あそ}ぶ？')}${sections.join('')}`, 'solid');
  handleClicks(screen, {
    '[data-go]': () => go('mapSelect'),
    '[data-r]': (button) => {
      const { m: map, r: regionIds } = button.dataset;
      const { name } = REGION_GROUPS[map].find((group) => group.regions.join(',') === regionIds);
      showSetup(go, { map, regions: regionIds.split(','), label: name });
    },
  });
}
