// Pointer trails use screen pixels. The plane itself moves in the artwork's
// 1800 × 600 coordinates, including the portion cropped on narrow screens.
export function watchBreeze(
  sky: HTMLElement, plane: SVGGElement, trails: SVGSVGElement, flight: SVGGElement,
  dragged: { current: boolean },
) {
  let previous: PointerEvent | undefined;
  let press: { x: number; y: number } | undefined;
  let lastTrail = -Infinity;
  let nextTrail = 0;
  let frame = 0;
  let lastTime = 0;
  let x = 0, y = 0, vx = 0, vy = 0;

  // A damped spring lets consecutive swipes add to or reverse the same impulse.
  // Stop requesting frames when the plane is back at rest.
  function settle(now: number) {
    const dt = Math.min(0.032, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    vx -= (115 * x + 14 * vx) * dt;
    vy -= (115 * y + 14 * vy) * dt;
    x += vx * dt;
    y += vy * dt;
    if (Math.abs(x) + Math.abs(y) + (Math.abs(vx) + Math.abs(vy)) / 10 < 0.3) {
      stop();
      return;
    }
    // Soften strong gusts near the end of the plane's travel.
    const left = 115 * Math.tanh(x / 115);
    const top = 70 * Math.tanh(y / 70);
    plane.setAttribute("transform", `translate(${left} ${top}) rotate(${top * 0.09 - left * 0.05})`);
    frame = requestAnimationFrame(settle);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = x = y = vx = vy = 0;
    plane.removeAttribute("transform");
  }

  function start(event: PointerEvent) {
    if (!event.isPrimary) return;
    previous = event;
    if (event.type === "pointerdown") {
      dragged.current = false;
      press = { x: event.clientX, y: event.clientY };
    }
  }

  function move(event: PointerEvent) {
    if (!event.isPrimary) return;
    if (press && event.buttons && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 8) {
      dragged.current = true;
    }
    const from = previous;
    if (!from || from.pointerId !== event.pointerId) return start(event);
    // A mouse entering from outside gets a light updraft even before the next motion sample.
    const entering = from.type === "pointerenter" && event.pointerType === "mouse";
    const dx = entering ? 22 : event.clientX - from.clientX;
    const dy = entering ? -12 : event.clientY - from.clientY;
    const length = Math.hypot(dx, dy);
    if (length < 3) return;
    previous = event;

    if (flight.getAnimations().length) return;
    const rect = plane.ownerSVGElement?.getBoundingClientRect();
    if (!rect?.width) return;
    const unit = 1800 / rect.width;
    const distance = Math.hypot((event.clientX - rect.left) * unit - 1200, (event.clientY - rect.top) * unit - 246);
    const speed = Math.min(1, length / Math.max(8, event.timeStamp - from.timeStamp));
    const strength = (0.38 + 0.62 * Math.exp(-distance / 440)) * (3.5 + 2.8 * speed);
    const impulse = strength * Math.min(unit, 156 / length);
    vx = Math.max(-1500, Math.min(1500, vx + dx * impulse));
    vy = Math.max(-1000, Math.min(1000, vy + (dy - length * 0.32) * impulse));
    if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(settle);
    }

    // Reuse a small pool of short-lived curls, oriented along the swipe.
    if (event.timeStamp - lastTrail < 92) return;
    lastTrail = event.timeStamp;
    const area = trails.getBoundingClientRect();
    const curl = trails.children[nextTrail++ % trails.childElementCount];
    const angle = Math.atan2(dy, dx);
    const origin = `translate(${event.clientX - area.left}px, ${event.clientY - area.top}px) rotate(${angle}rad)`;
    const size = (0.72 + 0.36 * speed) * Math.min(1, area.width / 435);
    curl.animate([
      { transform: `${origin} scale(${size * 0.45}) translateX(-32px)`, opacity: 0.4 },
      { opacity: 0.85, offset: 0.18 },
      { transform: `${origin} scale(${size}) translateX(62px)`, opacity: 0 },
    ], { duration: 520, easing: "ease-out" });
  }

  const observer = new IntersectionObserver(([entry]) => {
    sky.toggleAttribute("data-offscreen", !entry.isIntersecting);
    if (!entry.isIntersecting) stop();
  });
  observer.observe(sky);
  sky.addEventListener("pointerenter", start);
  sky.addEventListener("pointerdown", start);
  sky.addEventListener("pointermove", move);
  return () => {
    observer.disconnect();
    sky.removeEventListener("pointerenter", start);
    sky.removeEventListener("pointerdown", start);
    sky.removeEventListener("pointermove", move);
    stop();
  };
}
