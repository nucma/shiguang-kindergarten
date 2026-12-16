import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon';

export interface ListOption { value: string; label: string }

interface ListboxProps {
  label: string;
  value: string;
  options: readonly ListOption[];
  onChange: (value: string) => void;
  testId?: string;
}

/**
 * 自绘 listbox —— 不渲染原生 select/option，规避 UA 展开态系统蓝。
 * ARIA：trigger 带 aria-haspopup/expanded/controls；面板 role=listbox；
 * 每项 role=option + aria-selected；↑↓ 移动、Enter/Space 选中、Esc 关闭回焦。
 */
export function Listbox({ label, value, options, onChange, testId }: ListboxProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const panelId = useId();

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    optionRefs.current[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const openWith = (index: number) => {
    setActive(Math.min(Math.max(index, 0), options.length - 1));
    setOpen(true);
  };

  const close = (returnFocus = false) => {
    setOpen(false);
    if (returnFocus) requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const choose = (v: string) => {
    onChange(v);
    close(true);
  };

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openWith(e.key === 'ArrowDown' ? Math.max(0, options.findIndex((o) => o.value === value)) : options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openWith(Math.max(0, options.findIndex((o) => o.value === value)));
    } else if (e.key === 'Escape') close();
  };

  const onOptionKey = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((index + 1) % options.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((index - 1 + options.length) % options.length);
    } else if (e.key === 'Home') {
      e.preventDefault(); setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault(); setActive(options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault(); choose(options[index].value);
    } else if (e.key === 'Escape') {
      e.preventDefault(); close(true);
    }
  };

  return (
    <div className="listbox" ref={rootRef} data-testid={testId}>
      <button
        ref={triggerRef}
        type="button"
        className="listbox__trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => (open ? close() : openWith(Math.max(0, options.findIndex((o) => o.value === value))))}
        onKeyDown={onTriggerKey}
      >
        <span>{selected?.label}</span>
        <Icon name="sort" size="sm" className="listbox__chev" />
      </button>
      {open && (
        <ul className="listbox__panel" role="listbox" aria-label={label} id={panelId}>
          {options.map((o, i) => (
            <li
              key={o.value}
              ref={(el) => { optionRefs.current[i] = el; }}
              className={`listbox__option ${i === active ? 'is-active' : ''}`}
              role="option"
              aria-selected={o.value === value}
              tabIndex={-1}
              onClick={() => choose(o.value)}
              onKeyDown={(e) => onOptionKey(e, i)}
            >
              <span>{o.label}</span>
              {o.value === value && <Icon name="check" size="sm" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
