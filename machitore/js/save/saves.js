// 対戦の続き。3つまで。中身は対戦の状態（rules/engine.js の state）に、保存した時刻 savedAt を足した物
import { store } from './storage.js';

const SAVE_KEYS = ['save', 'save2', 'save3'];
const STATE_VERSION = 1; // この番号の state だけを読む

// 場所の番号（0〜2）の順に、{ slot 番号, s 対戦の状態 } を並べた配列。空いている場所と、終わった対戦は null
export const savedGames = () =>
  SAVE_KEYS.map((key, slot) => {
    const state = store.get(key, null);
    const canContinue = state && state.v === STATE_VERSION && state.phase !== 'over';
    return canContinue ? { slot, s: state } : null;
  });

export const saveGame = (slot, state) => store.set(SAVE_KEYS[slot], { ...state, savedAt: Date.now() });
export const deleteSave = (slot) => store.del(SAVE_KEYS[slot]);

// 空いている場所の番号。なければ -1
export const freeSlot = () => savedGames().findIndex((saved) => !saved);
