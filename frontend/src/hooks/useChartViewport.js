import { useLayoutEffect, useRef, useState } from 'react';

export function useChartViewport(stage, domain, minimumSpan, left, width, clearSelection) {
  const [viewport, setViewport] = useState(null);
  const active = viewport?.domain === domain ? viewport.range : null;
  const range = active || domain;
  const pointers = useRef(new Map());
  const drag = useRef(null);

  function fraction(clientX) {
    const offset = clientX - stage.current.getBoundingClientRect().left - left;
    return Math.max(0, Math.min(1, offset / width));
  }

  function adjust(source, factor, origin, destination = origin) {
    const extent = domain[1] - domain[0];
    const span = (source[1] - source[0]);
    const next = Math.min(extent, Math.max(minimumSpan, span * factor));
    const start = Math.max(domain[0], Math.min(domain[1] - next, source[0] + span * origin - next * destination));
    clearSelection(null);
    setViewport(next === extent ? null : { domain, range: [start, start + next] });
  }

  useLayoutEffect(() => {
    if (!domain) return;
    const element = stage.current;
    function wheel(event) {
      const zoom = event.ctrlKey;
      const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      if (!zoom && (!horizontal || !active)) return;
      if (zoom && !event.deltaY) return;
      event.preventDefault();
      const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1;
      const cursor = fraction(event.clientX);
      if (zoom) adjust(range, Math.exp(Math.max(-2, Math.min(2, event.deltaY * units * .004))), cursor);
      else adjust(range, 1, event.deltaX * units / width, 0);
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  });

  useLayoutEffect(() => {
    pointers.current.clear();
    drag.current = null;
  }, [domain]);

  function down(event) {
    if (!domain || event.button !== 0 || pointers.current.size === 2) return false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = pointers.current.values();
      drag.current = { range, x: (a.x + b.x) / 2, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), moved: true };
      clearSelection(null);
      return true;
    }
    drag.current = { range, x: event.clientX, moved: false };
    return false;
  }

  function move(event) {
    if (!pointers.current.has(event.pointerId) || !drag.current) return false;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const gesture = drag.current;
    if (pointers.current.size === 2) {
      const [a, b] = pointers.current.values();
      const distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      adjust(gesture.range, gesture.distance / distance, fraction(gesture.x), fraction((a.x + b.x) / 2));
      return true;
    }
    const distance = event.clientX - gesture.x;
    if (!active && !gesture.moved) return false;
    if (!gesture.moved && Math.abs(distance) < 6) return false;
    gesture.moved = true;
    adjust(gesture.range, 1, -distance / width, 0);
    return true;
  }

  function up(event) {
    if (!pointers.current.delete(event.pointerId)) return;
    const [remaining] = pointers.current.values();
    drag.current = remaining === undefined ? null : { range, x: remaining.x, moved: true };
  }

  function reset() {
    clearSelection(null);
    setViewport(null);
  }

  function key(event) {
    if (!domain) return false;
    if (event.key === '+' || event.key === '=') adjust(range, .7, .5);
    else if (event.key === '-') adjust(range, 1 / .7, .5);
    else if (event.key === '0' && active) reset();
    else if (active && event.shiftKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      adjust(range, 1, event.key === 'ArrowLeft' ? -.15 : .15, 0);
    } else return false;
    event.preventDefault();
    return true;
  }

  return { active, down, move, up, key, reset };
}
