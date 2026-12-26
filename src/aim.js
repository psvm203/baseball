// Both renderers use the center of the strike zone as (0, 0), with +y up.
export function pitchTarget(zone, u, v) {
  const limit = (n) => Math.max(-1.8, Math.min(1.8, n));
  return {
    x: limit(((u - zone.left) * 2) / zone.width - 1),
    y: limit(1 - ((v - zone.top) * 2) / zone.height),
  };
}

export function pitchDirection(dx, dy) {
  if (Math.hypot(dx, dy) < 14) return -1;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 1 : 3;
  return dy > 0 ? 2 : 0;
}

// Dragging from the target throws the pitch in that direction. A plain click
// leaves the target in place, and the same four labels become buttons.
export function setupAim(canvas, zone, getTypes, throwPitch) {
  const wheel = document.createElement("div");
  wheel.className = "pitchWheel";
  const arrows = ["↑", "→", "↓", "←"];
  const buttons = arrows.map((_, i) => {
    const button = wheel.appendChild(document.createElement("button"));
    button.type = "button";
    // The tap that sets a target can also click a button that opens under it,
    // so a button needs a press of its own. Keyboard clicks have no detail.
    button.onclick = (e) => {
      if (aim?.pressed || !e.detail) release(i);
    };
    return button;
  });
  let aim, drag;
  wheel.addEventListener("pointerdown", () => {
    if (aim) aim.pressed = true;
  });
  function cancel() {
    const id = drag?.id;
    aim = drag = null;
    wheel.remove();
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function cancelDrag() {
    if (drag) cancel();
  }
  function release(index) {
    if (!aim) return;
    const { types, target } = aim;
    cancel();
    // The mound camera faces the plate. Pitch coordinates face the outfield.
    if (getTypes()) throwPitch(types[index], { x: -target.x, y: target.y });
  }
  function select(e) {
    const index = pitchDirection(e.offsetX - drag.x, e.offsetY - drag.y);
    buttons.forEach((b, i) => b.classList.toggle("chosen", i === index));
    return index;
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    const types = getTypes();
    if (!types) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    // Offsets follow the canvas even when a phone shows it turned on its side.
    const target = pitchTarget(
      zone,
      e.offsetX / canvas.clientWidth,
      e.offsetY / canvas.clientHeight,
    );
    aim = { target, types };
    drag = { id: e.pointerId, x: e.offsetX, y: e.offsetY };
    const u = zone.left + ((target.x + 1) * zone.width) / 2;
    const v = zone.top + ((1 - target.y) * zone.height) / 2;
    wheel.style.setProperty("--u", u);
    wheel.style.setProperty("--v", v);
    buttons.forEach((b, i) => (b.textContent = arrows[i] + " " + types[i]));
    select(e);
    wheel.classList.remove("pinned");
    canvas.parentElement.append(wheel);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (drag?.id === e.pointerId) select(e);
  });
  canvas.addEventListener("pointerup", (e) => {
    if (drag?.id !== e.pointerId) return;
    const index = select(e);
    if (index >= 0) return release(index);
    drag = null;
    wheel.classList.add("pinned");
  });
  for (const event of ["pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(event, (e) => {
      if (drag?.id === e.pointerId) cancel();
    });
  }
  // A phone resizes the page when its address bar hides, so a pinned target stays.
  window.addEventListener("blur", cancelDrag);
  window.addEventListener("resize", cancelDrag);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") cancel();
  });
  return cancel;
}
