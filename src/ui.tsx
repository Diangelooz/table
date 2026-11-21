import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

const paths: Record<string, ReactNode> = {
  home: <path d="M3.5 10.5 12 3.5l8.5 7M5.5 9.5V20h13V9.5" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m15.6 8.4-2 5.2-5.2 2 2-5.2z" />
    </>
  ),
  storefront: (
    <>
      <path d="M12 2.6a2.7 2.7 0 0 1 2.7 2.7c0 1.9-2.7 4-2.7 4S9.3 7.2 9.3 5.3A2.7 2.7 0 0 1 12 2.6Z" />
      <circle cx="12" cy="5.3" r="0.9" />
      <path d="M4.3 12.3 5.7 9.5h12.6l1.4 2.8" />
      <path d="M4.3 12.3h15.4v8.2H4.3z" />
      <path d="M9.9 20.5v-4h4.2v4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  bookmark: <path d="M6.5 4.5h11v16l-5.5-4-5.5 4z" />,
  video: (
    <>
      <rect x="2.8" y="6.2" width="12.2" height="11.6" rx="2.6" />
      <path d="M15.6 10.4 20.8 7.3a1 1 0 0 1 1.5.9v7.6a1 1 0 0 1-1.5.9l-5.2-3.1z" />
    </>
  ),
  repost: (
    <>
      <path d="M4 9V7.5A3.5 3.5 0 0 1 7.5 4H18" />
      <path d="m14.5 1.5 3.5 3-3.5 3" />
      <path d="M20 15v1.5A3.5 3.5 0 0 1 16.5 20H6" />
      <path d="m9.5 22.5-3.5-3 3.5-3" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.7" />
      <path d="M4.8 20c.6-3.7 3.6-5.6 7.2-5.6s6.6 1.9 7.2 5.6" />
    </>
  ),
  heart: <path d="M12 20s-7.3-4.4-7.3-9.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.3 3c0 5-7.3 9.4-7.3 9.4Z" />,
  comment: <path d="M20.5 11.6c0 4-3.8 7.2-8.5 7.2-1 0-2-.15-2.9-.42L4.5 20l1.2-3.6C4.4 15.1 3.5 13.5 3.5 11.6c0-4 3.8-7.2 8.5-7.2s8.5 3.2 8.5 7.2Z" />,
  share: <path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8z" />,
  music: (
    <>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.6" />
      <circle cx="16.5" cy="16" r="2.6" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s6.5-6.2 6.5-11a6.5 6.5 0 1 0-13 0C5.5 14.8 12 21 12 21Z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  star: <path d="m12 3.8 2.6 5.3 5.9.85-4.25 4.15 1 5.9L12 17.2l-5.25 2.8 1-5.9L3.5 9.95l5.9-.85z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  users: (
    <>
      <circle cx="9.5" cy="8.5" r="3.4" />
      <path d="M3 20c.5-3.4 3.1-5.2 6.5-5.2s6 1.8 6.5 5.2M16 5.4a3.4 3.4 0 0 1 0 6.5M17.5 14.2c2.1.5 3.4 2.3 3.8 5.8" />
    </>
  ),
  play: <path d="M8 5.2 19 12 8 18.8z" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  back: <path d="M15 4.5 7.5 12l7.5 7.5" />,
  close: <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  check: <path d="m4.5 12.5 5 5 10-11" />,
  filter: <path d="M3.5 6h17M6.5 12h11M10 18h4" />,
  map: <path d="M9 3.5 3.5 5.8v14.7L9 18.2l6 2.3 5.5-2.3V3.5L15 5.8zM9 3.5v14.7M15 5.8v14.7" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  flame: <path d="M12 21c3.6 0 6-2.3 6-5.6 0-4.6-4.2-5.6-3.4-11.4-3 1.3-5.1 4-5.1 6.5 0 1.4-.7 2-1.6 2-.9 0-1.4-.7-1.5-1.6C5.2 12 6 15.4 6 15.4 6 18.7 8.4 21 12 21Z" />,
  cart: (
    <>
      <path d="M3 4.5h2.2l2.3 11h10l2.2-8H6" />
      <circle cx="9" cy="19" r="1.4" />
      <circle cx="17" cy="19" r="1.4" />
    </>
  ),
  sparkle: <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />,
  arrow: <path d="M7 17 17 7M9 7h8v8" />,
  send: <path d="M21 3 3 10.5l7 2.5 2.5 7z" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.3" />
      <circle cx="12" cy="12" r="1.3" />
      <circle cx="19" cy="12" r="1.3" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  chart: <path d="M4 20V4M4 20h16M8 16v-4M12.5 16V8M17 16v-6" />,
  dollar: <path d="M12 3v18M16.5 7.2c-.8-1.3-2.4-1.9-4.2-1.9-2.4 0-4 1.1-4 2.9 0 4 8.4 2 8.4 6.2 0 1.8-1.8 3-4.4 3-2 0-3.7-.7-4.6-2.1" />,
  verified: <path d="m8.7 12.2 2.2 2.2 4.5-4.7" />,
  grid: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.6" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  camera: (
    <>
      <path d="M3.5 8.5h3l1.6-2.4h7.8L17.5 8.5h3v11h-17z" />
      <circle cx="12" cy="14" r="3.3" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 11.5v-7h7L20 14l-6.5 6.5z" />
      <circle cx="7.5" cy="8" r="1.1" />
    </>
  ),
  book: <path d="M4 4.5h6.5A2.5 2.5 0 0 1 13 7v13a2 2 0 0 0-2-2H4zM20 4.5h-4.5A2.5 2.5 0 0 0 13 7v13a2 2 0 0 1 2-2h5z" />,
  bell: <path d="M6.5 17V11a5.5 5.5 0 0 1 11 0v6M4.5 17h15M10 20h4" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" />
    </>
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
  lightning: <path d="M13 2 5 14h6l-1 8 8-12h-6z" />,
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="10.5" rx="2.5" />
      <path d="M8.2 10V7.2a3.8 3.8 0 0 1 7.6 0V10" />
    </>
  ),
  utensils: <path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 10v11M17 3c-1.6 1.6-2 3.2-2 5.5 0 1.7.8 2.5 2 2.5s2-.8 2-2.5C19 6.2 18.6 4.6 17 3zM17 11v10" />,
};

export type IconName = keyof typeof paths;

export function Icon({
  name,
  size = 22,
  filled = false,
  strokeWidth = 1.7,
  className,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
  strokeWidth?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

export function Logo({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className ? `logo ${className}` : "logo"}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label="TABLE"
    >
      <g className="logo-ink">
        <rect x="10" y="45" width="8" height="48.5" rx="4" />
        <rect x="102" y="45" width="8" height="48.5" rx="4" />
        <rect x="56" y="69" width="8" height="44" rx="4" />
        <path d="M8 35 57.6 61.2Q60 62.5 62.4 61.2L112 35V46.5L62.4 72.8Q60 74.1 57.6 72.8L8 46.5Z" />
        <rect x="-37" y="-37" width="74" height="74" rx="6" transform="translate(60 32) scale(1 0.507) rotate(45)" />
      </g>
      <rect
        className="logo-paper"
        x="-31"
        y="-31"
        width="62"
        height="62"
        rx="4.5"
        transform="translate(60 32) scale(1 0.44) rotate(45)"
      />
      <ellipse className="logo-paper" cx="60" cy="32" rx="24.5" ry="17.8" />
      <ellipse className="logo-ring" cx="60" cy="32" rx="18" ry="12.2" strokeWidth="3" />
      <g className="logo-ink" transform="rotate(-33 60 32)">
        <rect x="51.2" y="17" width="1.8" height="6" rx="0.9" />
        <rect x="53.8" y="17" width="1.8" height="6" rx="0.9" />
        <rect x="56.4" y="17" width="1.8" height="6" rx="0.9" />
        <path d="M51.2 22h7v4.2a3.5 3.5 0 0 1-7 0Z" />
        <rect x="53.7" y="25.8" width="2" height="16.2" rx="1" />
        <ellipse cx="67.8" cy="21.2" rx="4.6" ry="6.2" />
        <rect x="66.7" y="25.4" width="2.2" height="16.6" rx="1.1" />
      </g>
    </svg>
  );
}

export function Verified({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="Verified creator">
      <path
        fill="#FFC46B"
        d="m12 1.8 2.5 2.1 3.2-.4 1 3.1 2.8 1.7-1.1 3 1.1 3-2.8 1.7-1 3.1-3.2-.4L12 22.2l-2.5-2.1-3.2.4-1-3.1L2.5 15l1.1-3-1.1-3 2.8-1.7 1-3.1 3.2.4z"
      />
      <path d="m8.3 12.1 2.4 2.4 5-5.2" fill="none" stroke="#141014" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Avatar({
  name,
  color,
  size = 40,
  ring = false,
  src,
}: {
  name: string;
  color: string;
  size?: number;
  ring?: boolean;
  src?: string | null;
}) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <span
      className={`avatar${ring ? " avatar-ring" : ""}${src ? " has-media" : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `linear-gradient(145deg, ${color}, ${color}99 55%, #232329)`,
      }}
    >
      {src ? <img src={src} alt="" /> : initials}
    </span>
  );
}

export function Chip({
  children,
  active = false,
  onClick,
  tone = "default",
}: {
  children: ReactNode;
  active?: boolean;
  onClick?: () => void;
  tone?: "default" | "sponsored" | "muted";
}) {
  const cls = `chip${active ? " chip-active" : ""}${tone !== "default" ? ` chip-${tone}` : ""}`;
  if (!onClick) return <span className={cls}>{children}</span>;
  return (
    <button type="button" className={cls} onClick={onClick} aria-pressed={active}>
      {children}
    </button>
  );
}

export function Stars({ value, count }: { value: number; count?: number }) {
  return (
    <span className="stars" aria-label={`${value} out of 5`}>
      <Icon name="star" size={13} filled />
      <strong>{value.toFixed(1)}</strong>
      {count !== undefined && <span className="stars-count">({count.toLocaleString()})</span>}
    </span>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  full = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  full?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="sheet-layer" role="dialog" aria-modal="true" aria-label={title ?? "Panel"}>
      <button className="sheet-backdrop" aria-label="Close panel" onClick={onClose} />
      <div className={`sheet${full ? " sheet-full" : ""}`}>
        <div className="sheet-grip" />
        {title && (
          <div className="sheet-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          </div>
        )}
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body
  );
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="screen-head">
      <div className="screen-head-row">
        {onBack ? (
          <button className="icon-btn" onClick={onBack} aria-label="Back">
            <Icon name="back" size={20} />
          </button>
        ) : (
          <Logo size={32} />
        )}
        <div className="screen-head-actions">{right}</div>
      </div>
      <div className="screen-head-titles">
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
    </header>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          className={value === o.value ? "active" : ""}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({
  icon = "book",
  title,
  body,
  action,
}: {
  icon?: IconName;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      <p>{body}</p>
      {action}
    </div>
  );
}
