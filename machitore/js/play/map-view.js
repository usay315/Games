// 地図の見せ方。全体の見わたし、駒やマスへカメラを寄せること、地図のまちやランドマークのタップ
import { sfx } from '../sound/effects.js';
import { $ } from '../ui/dom.js';
import { landmarkPanel } from '../ui/panels/landmark.js';
import { townPanel } from '../ui/panels/town.js';

const OVERVIEW_PITCH = 66; // 見わたすときのカメラの角度（度）
const TAP_RANGE = 40; // まちをタップしたとみなす距離（px）

export function createMapView({ game, mapData, stage, hud, panel, messages }) {
  const { state, board } = game;
  const mapButton = $('[data-t="map"]', hud.tools);
  let isOverview = false;

  function setOverview(isOn) {
    isOverview = isOn;
    mapButton.classList.toggle('on', isOn);
  }

  // 見わたすときの中心。null なら、遊んでいるまちがすべて入るように合わせる
  function overviewCenter() {
    if (stage.geo.sphere) {
      const { lon, lat } = board.nodes[state.players[state.turn].at];
      return { lon, lat: Math.max(-35, Math.min(45, lat)) };
    }
    return state.regions || !game.goalKnown() ? null : stage.geo.home;
  }

  function showOverview() {
    const center = overviewCenter();
    if (center) {
      stage.look(center, { dist: stage.viewRange.all, pitch: OVERVIEW_PITCH });
      return;
    }
    const townNodes = board.townIds.map((id) => board.towns[id].node);
    stage.fit(townNodes, { max: stage.viewRange.all });
  }

  function toggle() {
    setOverview(!isOverview);
    if (isOverview) showOverview();
    else focusPlayer(state.turn);
  }

  function closeOverview() {
    if (isOverview) setOverview(false);
  }

  function focusPlayer(playerIndex, options) {
    closeOverview();
    stage.lookAtPlayer(playerIndex, options);
  }

  function lookAtNode(nodeIndex, options) {
    const { lon, lat } = board.nodes[nodeIndex];
    stage.look({ lon, lat }, options);
  }

  // 地図のタップ。ランドマークとまちが重なる所では、近いほうを開く
  function tap(x, y) {
    if ($('.sheet', panel)) return;
    const townNodes = board.townIds.map((id) => board.towns[id].node);
    const landmark = stage.markAt(x, y);
    const townNode = stage.nearest(x, y, townNodes, TAP_RANGE);
    const distanceTo = (target, height) => {
      const point = stage.project(target, height);
      return Math.hypot(point.x - x, point.y - y);
    };
    if (landmark && (townNode == null || distanceTo(landmark.frame, 1) < distanceTo(townNode))) {
      sfx.toggle();
      stage.bounce(landmark);
      landmarkPanel(panel, game, landmark);
    } else if (townNode != null) {
      townPanel(panel, game, mapData, board.nodes[townNode].town, {
        onWhy: (story) => messages.talk(story.text, true),
      });
    }
  }

  return { toggle, closeOverview, focusPlayer, lookAtNode, tap };
}
