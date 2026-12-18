import { useLayoutEffect, useRef, useState } from 'react';
import { Message } from './UI';

export function DeleteDialog({ title, mutation, onClose, onDelete }) {
  const ref = useRef(null);
  const exit = useRef(null);
  const [closing, setClosing] = useState(false);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      exit.current?.cancel();
      if (dialog.open) dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  async function dismiss() {
    const dialog = ref.current;
    if (!dialog || exit.current) return;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setClosing(true);
      const { opacity, scale } = getComputedStyle(dialog);
      exit.current = dialog.animate([{ opacity, scale }, { opacity: 0, scale: .98 }],
        { duration: 140, easing: 'ease-out', fill: 'forwards' });
      try { await exit.current.finished; } catch { return; }
    }
    onClose();
  }

  const disabled = mutation.busy || closing;
  return <dialog ref={ref} className="panel dialog" data-closing={closing || undefined} aria-labelledby="delete-title" onCancel={event => {
    event.preventDefault();
    if (!disabled) dismiss();
  }}>
    <h2 id="delete-title">Удалить запись?</h2>
    <p>{title}</p>
    <Message error>{mutation.error}</Message>
    <div className="button-row">
      <button type="button" className="button outline" autoFocus disabled={disabled} onClick={dismiss}>Отмена</button>
      <button type="button" className="button danger" disabled={disabled} onClick={() => onDelete(dismiss)}>Удалить</button>
    </div>
  </dialog>;
}
