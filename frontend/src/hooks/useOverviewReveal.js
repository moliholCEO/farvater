import { useLayoutEffect, useRef } from 'react';

const selector = '[data-overview-reveal]';
const delays = {
  title: 45, description: 95, historyLink: 145, buoy: 195,
  readingsTitle: 235, source: 275, time: 275, metric0: 315, metric1: 355, metric2: 395,
  extraReadings: 435, announcement: 470, chartTitle: 510, chartControls: 550, chart: 590,
  aboutTitle: 45, aboutDescription: 95, aboutBuoy: 195, aboutProcess: 235, aboutDesign: 275,
  aboutTech: 315, aboutProgress: 355, aboutTeam: 395, aboutMember0: 435, aboutMember1: 495, aboutMember2: 555,
  historyIntro: 45, historyControls: 95, historyPeriod: 145, historyPlot: 195, historyTable: 235,
};
const scrollDelays = { aboutMember1: 60, aboutMember2: 120 };

export function useOverviewReveal(enabled) {
  const root = useRef(null);
  const revealed = useRef(new Set());
  const animations = useRef(new Set());
  const startedAt = useRef(null);

  useLayoutEffect(() => {
    if (!enabled) return;
    const overview = root.current;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    startedAt.current ??= performance.now();

    function reveal(element, opening = false) {
      const step = element.dataset.overviewReveal;
      if (revealed.current.has(step)) return;
      revealed.current.add(step);
      if (motion.matches) return;
      const elapsed = performance.now() - startedAt.current;
      const delay = opening ? Math.max(0, delays[step] - elapsed) : scrollDelays[step] ?? 0;
      const animation = element.animate([
        { opacity: opening ? 0 : .55, translate: opening ? '0 10px' : '0 8px' },
        { opacity: 1, translate: 'none' },
      ], { duration: opening ? 540 : 440, delay, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
      animation.id = 'overview-reveal-' + step;
      animations.current.add(animation);
      animation.onfinish = animation.oncancel = () => animations.current.delete(animation);
    }

    const viewport = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        viewport.unobserve(target);
        reveal(target);
      }
    }, { rootMargin: '0px 0px 32px 0px' });

    function observeSteps() {
      const opening = window.scrollY < 8 && performance.now() - startedAt.current < 450;
      for (const element of overview.querySelectorAll(selector)) {
        if (revealed.current.has(element.dataset.overviewReveal) || element.closest('[hidden], [inert]')) continue;
        const { top, bottom } = element.getBoundingClientRect();
        if (top < window.innerHeight && bottom > 0) reveal(element, opening);
        else viewport.observe(element);
      }
    }

    // Data can mount new steps while the overview and SVG stay in place.
    const content = new MutationObserver(records => {
      if (records.some(record => record.type === 'attributes' || [...record.addedNodes].some(node =>
        node.nodeType === Node.ELEMENT_NODE && (node.matches(selector) || node.querySelector(selector))
      ))) observeSteps();
    });
    const stopMotion = () => {
      if (motion.matches) animations.current.forEach(animation => animation.cancel());
    };
    const skipPendingDelay = () => {
      for (const animation of animations.current) {
        const { duration, delay } = animation.effect.getTiming();
        if (duration === 540 && typeof animation.currentTime === 'number' && animation.currentTime < delay) {
          animation.currentTime = delay + 100;
        }
      }
    };
    observeSteps();
    content.observe(overview, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-overview-reveal'] });
    motion.addEventListener('change', stopMotion);
    window.addEventListener('scroll', skipPendingDelay, { passive: true });
    overview.addEventListener('focusin', skipPendingDelay);
    return () => {
      viewport.disconnect();
      content.disconnect();
      motion.removeEventListener('change', stopMotion);
      window.removeEventListener('scroll', skipPendingDelay);
      overview.removeEventListener('focusin', skipPendingDelay);
    };
  }, [enabled]);

  return root;
}
