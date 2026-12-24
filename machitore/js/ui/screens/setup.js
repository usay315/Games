// 遊びの準備の画面。参加する人とルールを選び、createGame に渡す opts を作って遊びを始める
// 選んだ内容（draft）は端末に保存し、次に開いたときの初めの値にする
import { CHARACTERS } from '../../characters.js';
import { CONFIG } from '../../config.js';
import { knownFeatures } from '../../save/features.js';
import { unlockedSkins } from '../../save/medals.js';
import { myTowns } from '../../save/my-towns.js';
import { weakQuestions } from '../../save/quiz-log.js';
import { deleteSave, freeSlot } from '../../save/saves.js';
import { store } from '../../save/storage.js';
import { onSegment } from '../segment-buttons.js';
import { saveOption } from '../settings-rows.js';
import { pickSavedGame } from './saved-games.js';
import { handleClicks, redrawInPlace, showScreen } from './screen-base.js';
import { openCharacterSheet, openSkinSheet } from './setup-sheets.js';
import { setupHTML } from './setup-view.js';

// 初めて開いたときの内容。slots の on は、me が人、cpu が CPU、no が参加しない。q はクイズの学年、c は CPU の強さ
const DEFAULT_DRAFT = {
  far: 'normal',
  team: 0,
  feat: 'step',
  mine: 'on',
  slots: [
    { on: 'me', char: 'yu', q: 1, c: 'normal' },
    { on: 'cpu', char: 'gaku', q: 2, c: 'easy' },
    { on: 'cpu', char: 'rin', q: 2, c: 'normal' },
    { on: 'no', char: 'rex', q: 2, c: 'normal' },
  ],
  years: 3,
  pest: 'on',
  tricks: 'on',
  riddle: 'off',
  cheer: 'on',
};
const CPU_QUIZ_LEVEL = 2;

function loadDraft(regions) {
  const draft = { ...structuredClone(DEFAULT_DRAFT), ...store.get('setup', {}) };
  // 地方だけの地図はせまいので、初めての人には1年をすすめる
  if (regions && !store.get('setup', null)) draft.years = 1;
  return draft;
}

// 押したボタンの内容を draft に入れる。key は on0・q1 のように、項目と slots の番号をつないだもの
function applyChoice(draft, key, value) {
  const [, field, index] = key.match(/^(on|q|c|h)(\d)$/) || [];
  if (field) {
    const isNumber = field === 'q' || field === 'h';
    draft.slots[index][field] = isNumber ? Number(value) : value;
  } else if (key === 'years') {
    const isDuel = value === 'duel';
    draft.duel = isDuel ? 1 : 0;
    draft.years = isDuel ? 1 : Number(value);
  } else if (key === 'pace') {
    saveOption(key, value);
  } else {
    draft[key] = key === 'team' || key === 'hand' ? Number(value) : value;
  }
  const hasPlayer = draft.slots.some((slot) => slot.on !== 'no');
  if (!hasPlayer) draft.slots[0].on = 'me';
}

function playerOptions(draft, slot, map, skins) {
  const isHuman = slot.on === 'me';
  return {
    char: slot.char,
    name: CHARACTERS[slot.char].name,
    human: isHuman,
    level: slot.c,
    plus: draft.hand ? slot.h || 0 : 0,
    skin: skins.some((skin) => skin.id === slot.skin) ? slot.skin : '',
    quizLv: isHuman ? slot.q : CPU_QUIZ_LEVEL,
    weak: isHuman ? weakQuestions(map, slot.q) : [],
  };
}

function gameOptions(draft, { map, regions, skins, knownFeatureCount }) {
  const slots = draft.slots.filter((slot) => slot.on !== 'no');
  return {
    far: draft.far,
    duel: !!draft.duel,
    party: draft.party !== 'off',
    coop: slots.length ? draft.team : 0,
    feat: draft.feat === 'all' ? 'all' : knownFeatureCount,
    custom: draft.mine === 'on' ? myTowns().filter((town) => town.map === map) : [],
    years: draft.years,
    regions,
    pest: slots.length > 1 ? draft.pest : 'off',
    tricks: draft.tricks === 'on',
    riddle: draft.riddle === 'on',
    cheer: draft.cheer === 'on',
    players: slots.map((slot) => playerOptions(draft, slot, map, skins)),
  };
}

// 保存の空きに start(slot) で始める。空きがなければ、消すつづきを選ばせる
function startInFreeSlot(start) {
  const slot = freeSlot();
  if (slot >= 0) {
    start(slot);
    return;
  }
  pickSavedGame({
    title: 'どれを {消|け}して はじめる？',
    note: '<p class="ctr sub">つづきは 3つまで ほぞん できるよ</p>',
    onPick: (saved) => {
      deleteSave(saved.slot);
      start(saved.slot);
    },
  });
}

// regions は、地方だけで遊ぶときの地方の id。label はその名前
export function showSetup(go, { map, regions = null, label = '' }) {
  const draft = loadDraft(regions);
  const skins = unlockedSkins();
  const knownFeatureCount = knownFeatures();
  const context = {
    map,
    label,
    skins,
    hasNewFeatures: knownFeatureCount < CONFIG.features.length,
    myTownCount: myTowns().filter((town) => town.map === map).length,
  };
  const screen = showScreen('', 'solid');
  const draw = () => {
    screen.innerHTML = setupHTML(draft, context);
  };
  const save = () => store.set('setup', draft);
  const saveAndRedraw = () => {
    save();
    redrawInPlace(screen, draw);
  };
  const saveAndDraw = () => {
    save();
    draw();
  };
  draw();

  onSegment(screen, (key, value) => {
    applyChoice(draft, key, value);
    saveAndRedraw();
  });
  handleClicks(screen, {
    '[data-go]': () => go('mapSelect'),
    '[data-more]': () => {
      draft.more = !draft.more;
      saveAndRedraw();
    },
    '[data-face]': (button) => openCharacterSheet(draft.slots, Number(button.dataset.face), saveAndDraw),
    '[data-skin]': (button) => openSkinSheet(draft.slots, Number(button.dataset.skin), skins, saveAndDraw),
    '[data-start]': () =>
      startInFreeSlot((slot) =>
        go('start', { map, slot, opts: gameOptions(draft, { map, regions, skins, knownFeatureCount }) }),
      ),
  });
}
