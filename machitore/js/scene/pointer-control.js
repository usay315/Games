// 地図にさわる操作。引っぱって見渡す、2本の指でつまむかホイールで大きさを変える、タップする

// これより長く動かしたら引っぱる操作とみなす（px）
const DRAG_START = 9;
// これより長くさわっていたら、タップとみなさない（ミリ秒）
const TAP_LIMIT = 500;

// タップすると onTap(x, y) を呼ぶ。x・y はキャンバスの左上からの位置（px）
export function createPointerControl(canvas, cameraControl, onTap) {
  // さわっている指。値は最後の位置
  const pointers = new Map();
  let movedDistance = 0;
  let pressedAt = 0;
  let pinchWidth = 0;

  const pinchDistance = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  function press(event) {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    // 指が離れたあとに届くことがあり、そのときは例外になる
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {}
    if (pointers.size === 1) {
      movedDistance = 0;
      pressedAt = performance.now();
    }
    if (pointers.size === 2) {
      pinchWidth = pinchDistance();
      // 指を1本に戻してもタップにしない
      movedDistance = Infinity;
    }
  }

  function move(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    movedDistance += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const width = pinchDistance();
      if (pinchWidth) cameraControl.zoomTo((cameraControl.targetDistance * pinchWidth) / width);
      pinchWidth = width;
    } else if (movedDistance > DRAG_START) {
      cameraControl.pan(dx, dy);
    }
  }

  function release(event) {
    const wasPressed = pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchWidth = 0;
    const isTap = movedDistance <= DRAG_START && performance.now() - pressedAt < TAP_LIMIT;
    if (event.type === 'pointerup' && wasPressed && !pointers.size && isTap) {
      const rect = canvas.getBoundingClientRect();
      onTap(event.clientX - rect.left, event.clientY - rect.top);
    }
  }

  function zoomByWheel(event) {
    event.preventDefault();
    cameraControl.zoomTo(cameraControl.targetDistance * Math.exp(event.deltaY * 0.0012));
  }

  const listeners = [
    ['pointerdown', press],
    ['pointermove', move],
    ['pointerup', release],
    ['pointercancel', release],
    ['wheel', zoomByWheel, { passive: false }],
  ];
  for (const [type, listener, options] of listeners) canvas.addEventListener(type, listener, options);

  return {
    isTouching: () => pointers.size > 0,
    dispose() {
      for (const [type, listener, options] of listeners) canvas.removeEventListener(type, listener, options);
    },
  };
}
