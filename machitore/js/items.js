// カプセルの 中身（アイテム）。使うと 1回で なくなる
// ・kind：move 進む・money お金・guard まもる・trick いたずら（「いじわる なし」の ときは 出ない）
// ・w：出やすさ・good：びりの 人に 出やすく する 度合い（0〜1）・target：だれに 使うか えらぶ・value：1〜6を えらぶ・shop：自分の お店を えらぶ
export const ITEMS = {
  dice2: { icon: '🎲', name: 'ダブルさいころ', kind: 'move', w: 10, good: 0.2, text: 'さいころを 2こ ふる' },
  dice3: { icon: '🎲', name: 'トリプルさいころ', kind: 'move', w: 6, good: 0.6, text: 'さいころを 3こ ふる' },
  dice5: { icon: '🚀', name: 'ロケットさいころ', kind: 'move', w: 2, good: 1, text: 'さいころを 5こも ふる' },
  pick: { icon: '🎯', name: 'ぴったりさいころ', kind: 'move', w: 8, good: 0.4, value: true, text: 'すきな 目（1〜6）を 出せる' },
  pass: { icon: '🎫', name: 'とっきゅうパス', kind: 'move', w: 4, good: 0.7, text: '3か月 さいころが 2こに なる' },
  heli: { icon: '🚁', name: 'ヘリコプター', kind: 'move', w: 5, good: 0.5, text: '同じ {地方|ちほう}の どこかの まちへ とぶ' },
  jump: { icon: '🎈', name: 'きまぐれ{気球|ききゅう}', kind: 'move', w: 4, good: 0.8, text: 'もくてきちの 近くの まちへ とぶ' },
  swap: { icon: '🔄', name: 'いれかえっこ', kind: 'move', w: 3, good: 0.7, target: true, text: 'えらんだ 人と {場所|ばしょ}を いれかえる' },
  cash: { icon: '🧧', name: 'おとしだま', kind: 'money', w: 7, good: 0.4, text: 'お金を もらう' },
  sale: { icon: '🏷️', name: 'バーゲン{券|けん}', kind: 'money', w: 6, good: 0.4, text: '{次|つぎ}に 買う お店が はんがく' },
  build: { icon: '🔨', name: 'リニューアル{券|けん}', kind: 'money', w: 5, good: 0.5, shop: true, text: '自分の お店を 1つ ただで {育|そだ}てる' },
  cat: { icon: '🐱', name: 'まねきねこ', kind: 'money', w: 5, good: 0.5, text: '3か月 もらえる お金の マスが 3{倍|ばい}' },
  charm: { icon: '🧿', name: 'おまもり', kind: 'guard', w: 6, good: 0.4, text: 'いたずらを 1回 ふせぐ（{持|も}って いるだけで きく）' },
  snack: { icon: '🍩', name: 'カラッポンの おやつ', kind: 'guard', w: 4, good: 0.6, text: 'カラッポンが 3か月 ねむる', need: 'pest' },
  bye: { icon: '🧹', name: 'おひっこし ほうき', kind: 'guard', w: 3, good: 0.8, target: true, text: 'カラッポンを えらんだ 人に うつす', need: 'pest' },
  goal: { icon: '🧭', name: 'もくてきち チェンジ', kind: 'guard', w: 3, good: 0.5, text: 'もくてきちを べつの まちに かえる' },
  snail: { icon: '🐌', name: 'のろのろ かたつむり', kind: 'trick', w: 5, good: 0.3, target: true, text: 'えらんだ 人の さいころが 2か月 はんぶん' },
  peek: { icon: '🎁', name: 'こうかん こ', kind: 'trick', w: 3, good: 0.3, target: true, text: 'えらんだ 人と カプセルを 1こ こうかん' },
};
