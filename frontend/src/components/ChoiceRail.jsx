import { useLayoutEffect, useRef } from 'react';

export function useSelectionIndicator(value) {
  const ref = useRef(null);
  const selection = useRef(value);
  useLayoutEffect(() => {
    const rail = ref.current;
    const chosen = rail.querySelector('[aria-pressed="true"], [aria-current="page"]');
    function sync(slide) {
      if (!chosen?.offsetWidth) {
        rail.removeAttribute('data-indicator');
        rail.removeAttribute('data-slide');
        return;
      }
      const bounds = {
        '--indicator-x': chosen.offsetLeft + 'px', '--indicator-y': chosen.offsetTop + 'px',
        '--indicator-width': chosen.offsetWidth + 'px', '--indicator-height': chosen.offsetHeight + 'px',
      };
      if (rail.hasAttribute('data-indicator') && Object.entries(bounds).every(([key, px]) =>
        rail.style.getPropertyValue(key) === px)) return;
      rail.toggleAttribute('data-slide', slide && rail.hasAttribute('data-indicator'));
      for (const [key, px] of Object.entries(bounds)) rail.style.setProperty(key, px);
      rail.setAttribute('data-indicator', '');
    }
    sync(selection.current !== value);
    selection.current = value;
    const observer = new ResizeObserver(() => sync(false));
    observer.observe(rail);
    for (const control of rail.querySelectorAll('button, a')) observer.observe(control);
    return () => observer.disconnect();
  }, [value]);
  return ref;
}

export function ChoiceRail({ label, options, value, onChange, className = '' }) {
  const ref = useSelectionIndicator(value);
  function navigate(event, index) {
    const last = options.length - 1;
    const next = { ArrowLeft: index ? index - 1 : last, ArrowRight: index < last ? index + 1 : 0,
      Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    ref.current.querySelectorAll('button')[next].focus();
    onChange(options[next].value);
  }
  return <div ref={ref} className={'choice-rail ' + className} role="group" aria-label={label}>
    {options.map((option, index) => <button key={option.value} type="button" aria-label={option.name}
      aria-pressed={option.value === value} onClick={() => onChange(option.value)}
      onKeyDown={event => navigate(event, index)}>{option.label}</button>)}
  </div>;
}
