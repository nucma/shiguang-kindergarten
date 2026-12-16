interface StampProps { enabled: boolean; text?: string; visible?: boolean }

/** 盖章反馈：180ms 且可关；关闭时直接显示终态，不做动画 */
export function Stamp({ enabled, text = '已盖章', visible = true }: StampProps) {
  if (!visible) return null;
  return (
    <span
      className={`stamp ${enabled ? '' : 'stamp--off'}`}
      data-testid="stamp-feedback"
      data-enabled={enabled ? 'true' : 'false'}
      aria-hidden="true"
    >
      {text}
    </span>
  );
}
