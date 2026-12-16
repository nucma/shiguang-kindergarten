import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface ThemedButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'quiet' | 'ghost';
  children: ReactNode;
}

/**
 * 高频操作统一 44px。所有按钮色由 CSS 变量驱动，组件内不出现任何裸色，
 * hover/active 从主色派生且各自带独立前景，focus 双环各 ≥3:1。
 */
export function ThemedButton({ variant = 'primary', className = '', children, ...rest }: ThemedButtonProps) {
  const variantClass = variant === 'quiet' ? 'btn-quiet' : variant === 'ghost' ? 'btn-ghost' : 'btn-primary';
  return <button type="button" {...rest} className={`btn ${variantClass} ${className}`.trim()}>{children}</button>;
}
