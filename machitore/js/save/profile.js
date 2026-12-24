// 端末に残す記録の入り口。中身は項目ごとのファイルにある。保存するキーの一覧は storage.js の先頭
export { store } from './storage.js';
export { zukan, addToZukan, addLandmark, addTown, addShop, countInZukan, addPlay } from './zukan.js';
export { records, countUp, addResult } from './records.js';
export { TRIPS_KEPT, recentTrips, tripRecord, addTrip } from './trips.js';
export { MEDALS, medals, checkMedals, SKINS, unlockedSkins } from './medals.js';
export { quizLog, addQuiz, weakQuestions } from './quiz-log.js';
export { savedGames, saveGame, deleteSave, freeSlot } from './saves.js';
export { myTowns, saveMyTown, deleteMyTown, cleanName } from './my-towns.js';
export { knownFeatures, learnFeature } from './features.js';
export { settings, setSetting } from './settings.js';
