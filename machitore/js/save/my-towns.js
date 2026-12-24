// じぶんのえき。画面で作ったまちを3つまで残す（保存の mine）。
// 形は地図のデータの towns と同じで、map（japan か world）と mine: true が付く
import { store } from './storage.js';

const TOWN_LIMIT = 3;

export const myTowns = () => store.get('mine', []);

// 同じ id のえきがあれば置きかえ、なければ足す
export function saveMyTown(town) {
  const towns = myTowns();
  const index = towns.findIndex((saved) => saved.id === town.id);
  if (index >= 0) towns[index] = town;
  else towns.push(town);
  return store.set('mine', towns.slice(0, TOWN_LIMIT));
}

export const deleteMyTown = (id) =>
  store.set(
    'mine',
    myTowns().filter((town) => town.id !== id),
  );

// 入力された名前を、ひらがな、カタカナ、英字、数字だけにする。
// 名前は HTML にそのまま入れるので、記号を残すと画面がこわれる
export const cleanName = (text, maxLength = 8) =>
  [...String(text).normalize('NFKC')]
    .filter((character) => /[ぁ-ゖァ-ヺーA-Za-z0-9]/.test(character))
    .slice(0, maxLength)
    .join('');
