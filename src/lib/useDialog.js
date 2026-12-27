import { useCallback, useEffect, useRef } from 'react';

const FOCUSABLE = 'input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href]';

// A dialog takes focus when it opens, keeps Tab inside, closes on Escape and
// hands focus back. The returned function goes on the dialog box as its ref.
export function useDialog(onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  const box = useRef(null);
  const from = useRef(null);

  const attach = useCallback((node) => {
    if (node && !box.current) {
      from.current = document.activeElement;
      box.current = node;
      (node.querySelector('input:not([type=file]), textarea') || node.querySelector(FOCUSABLE) || node).focus();
    } else if (!node && box.current) {
      box.current = null;
      if (from.current?.isConnected) from.current.focus();
    }
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (!box.current) return;
      if (event.key === 'Escape') { event.stopPropagation(); close.current(); return; }
      if (event.key !== 'Tab') return;
      const items = [...box.current.querySelectorAll(FOCUSABLE)].filter(item => item.offsetParent);
      if (!items.length) return;
      const [first, last] = [items[0], items.at(-1)];
      if (!box.current.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return attach;
}
