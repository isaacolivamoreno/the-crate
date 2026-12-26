import { useEffect, useLayoutEffect, useRef, useState } from "react";

const PIXELS_PER_RECORD = 64;

export function useCrateScrub(records) {
  const [surface, setSurface] = useState(null);
  const [active, setActive] = useState(0);
  const draw = useRef(null);
  const previous = useRef(records);
  const motion = useRef({ count: records.length, cursor: 0, target: 0, settleAt: 0, dragging: false, ignoreClickUntil: 0 });
  const frame = useRef(0);
  const last = useRef(0);

  function clamp(value) {
    return Math.max(0, Math.min(Math.max(0, motion.current.count - 1), value));
  }

  function tick(time) {
    const scrub = motion.current;
    const dt = Math.min(0.05, (time - last.current) / 1000);
    last.current = time;
    if (!scrub.dragging && time >= scrub.settleAt) scrub.target = Math.round(scrub.target);
    const eased = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 1 - Math.exp(-14 * dt);
    scrub.cursor += (scrub.target - scrub.cursor) * eased;
    if (Math.abs(scrub.target - scrub.cursor) < 0.002) scrub.cursor = scrub.target;
    setActive(Math.round(scrub.cursor));
    draw.current?.();
    const moving = scrub.cursor !== scrub.target || (!scrub.dragging && time < scrub.settleAt);
    frame.current = moving ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    if (!frame.current) {
      last.current = performance.now();
      frame.current = requestAnimationFrame(tick);
    }
  }

  function select(index) {
    const scrub = motion.current;
    const target = clamp(index);
    // Skip intervening animation for selections far from the current sleeve.
    if (Math.abs(target - scrub.cursor) > 8) scrub.cursor = target;
    scrub.target = target;
    scrub.settleAt = 0;
    scrub.dragging = false;
    wake();
  }

  function step(delta) {
    select(Math.round(motion.current.target) + delta);
  }

  useLayoutEffect(() => {
    const scrub = motion.current;
    const currentKey = previous.current[Math.round(scrub.cursor)]?.key;
    scrub.count = records.length;
    const index = Math.max(0, records.findIndex(record => record.key === currentKey));
    if (index !== Math.round(scrub.cursor)) scrub.cursor = scrub.target = index;
    scrub.target = clamp(scrub.target);
    setActive(index);
    draw.current?.();
    previous.current = records;
  }, [records]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  useEffect(() => {
    if (!surface) return;
    let pointer = null;

    function wheel(event) {
      const scrub = motion.current;
      if (scrub.count <= 1 || event.ctrlKey) return;
      const raw = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? 360 : 1;
      const pixels = raw * unit;
      // Wheel notches move one record. Trackpads move proportionally.
      const increment = Math.abs(pixels) >= 90 && event.deltaMode === 0 && Number.isInteger(raw)
        ? Math.sign(pixels) : pixels / PIXELS_PER_RECORD;
      const target = clamp(scrub.target + increment);
      if (target === scrub.target) return;
      event.preventDefault();
      scrub.target = target;
      scrub.settleAt = performance.now() + 140;
      wake();
    }

    function down(event) {
      if (!event.isPrimary || event.button !== 0 || motion.current.count <= 1) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null, time: performance.now(), velocity: 0 };
    }

    function move(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      const scrub = motion.current;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (!pointer.axis) {
        if (Math.hypot(dx, dy) < 7) return;
        pointer.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        surface.setPointerCapture(event.pointerId);
        scrub.dragging = true;
        scrub.target = scrub.cursor;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      const time = performance.now();
      const previous = scrub.target;
      const pixels = pointer.axis === "x" ? -dx : -dy;
      scrub.target = clamp(scrub.target + pixels / (event.pointerType === "touch" ? 46 : PIXELS_PER_RECORD));
      pointer.velocity = (scrub.target - previous) / Math.max(8, time - pointer.time);
      pointer.time = time;
      wake();
    }

    function up(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      const { axis, time, velocity } = pointer;
      pointer = null;
      if (!axis) return;
      const now = performance.now();
      const scrub = motion.current;
      const carry = event.type !== "pointercancel" && now - time < 80 ? velocity * 140 : 0;
      scrub.target = clamp(scrub.target + Math.max(-2, Math.min(2, carry)));
      scrub.settleAt = now + 60;
      scrub.dragging = false;
      scrub.ignoreClickUntil = now + 250;
      wake();
    }

    surface.addEventListener("wheel", wheel, { passive: false });
    surface.addEventListener("pointerdown", down);
    surface.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      surface.removeEventListener("wheel", wheel);
      surface.removeEventListener("pointerdown", down);
      surface.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      motion.current.dragging = false;
    };
  }, [surface]);

  return { active, setSurface, motion, draw, select, step };
}
