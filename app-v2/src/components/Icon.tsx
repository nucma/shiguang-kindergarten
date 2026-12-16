interface IconProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/** 全项目唯一图标入口：沿用旧项目 icons-remix.js 的 74 个 Remix SVG symbol */
export function Icon({ name, size = 'md', className = '' }: IconProps) {
  const sizeClass = size === 'sm' ? 'icon-sm' : size === 'lg' ? 'icon-lg' : '';
  return (
    <svg className={`icon ${sizeClass} ${className}`.trim()} aria-hidden="true" focusable="false">
      <use href={`${import.meta.env.BASE_URL}remix-sprite.svg#ic-${name}`} />
    </svg>
  );
}
