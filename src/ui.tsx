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
  copy: (
    <>
      <rect x="8.5" y="8.5" width="12" height="12" rx="2.2" />
      <path d="M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8" />
    </>
  ),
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
  stepBack: (
    <>
      <path d="M6 5v14" />
      <path d="M18.5 5.5 9 12l9.5 6.5z" />
    </>
  ),
  stepForward: (
    <>
      <path d="M18 5v14" />
      <path d="M5.5 5.5 15 12l-9.5 6.5z" />
    </>
  ),
  expand: <path d="M4 9V4.5h5M20 9V4.5h-5M4 15v4.5h5M20 15v4.5h-5" />,
  scissors: (
    <>
      <circle cx="6" cy="6.5" r="2.4" />
      <circle cx="6" cy="17.5" r="2.4" />
      <path d="M8.1 8.2 19.5 18.4M8.1 15.8 19.5 5.6" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.6h5V7" />
      <path d="m6.8 7 .9 12.6h8.6L17.2 7" />
      <path d="M10.3 10.8v5.4M13.7 10.8v5.4" />
    </>
  ),
  check: <path d="m4.5 12.5 5 5 10-11" />,
  filter: <path d="M3.5 6h17M6.5 12h11M10 18h4" />,
  magnet: (
    <>
      <path d="M6.5 3.5v8a5.5 5.5 0 0 0 11 0v-8" />
      <path d="M6.5 8h4M13.5 8h4" />
      <path d="M6.5 3.5h4M13.5 3.5h4" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7.5h8M18 7.5h2M4 16.5h4M14 16.5h6" />
      <circle cx="15" cy="7.5" r="2.2" />
      <circle cx="11" cy="16.5" r="2.2" />
    </>
  ),
  text: (
    <>
      <path d="M5 5.5h14M12 5.5v13" />
      <path d="M9 18.5h6" />
    </>
  ),
  transitions: (
    <>
      <rect x="3" y="4.5" width="8.5" height="15" rx="2" />
      <path d="M14 9.5 20.5 12 14 14.5z" />
    </>
  ),
  mic: (
    <>
      <rect x="9.2" y="3" width="5.6" height="10.4" rx="2.8" />
      <path d="M18.4 10.6v.9a6.4 6.4 0 0 1-12.8 0v-.9" />
      <path d="M12 17.9v3" />
    </>
  ),
  note: (
    <>
      <path d="M9 18V5.6l10-2v12.6" />
      <circle cx="6.6" cy="18" r="2.4" />
      <circle cx="16.6" cy="16.2" r="2.4" />
    </>
  ),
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
  clapper: (
    <>
      <path d="M3.6 9.4h16.8v10.2H3.6z" />
      <path d="m3.6 9.4 1.1-4.1 16.7 1.5-.9 2.6z" />
      <path d="m7.7 5.8 1.7 3M11.9 6.1l1.7 3M16.1 6.5l1.7 3" />
    </>
  ),
  gauge: (
    <>
      <path d="M4.2 17.6a8.4 8.4 0 1 1 15.6 0" />
      <path d="m12 14.2 3.9-4.1" />
      <circle cx="12" cy="14.9" r="1.3" />
    </>
  ),
  undo: (
    <>
      <path d="M9 5 4.5 9.5 9 14" />
      <path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />
    </>
  ),
  redo: (
    <>
      <path d="M15 5 19.5 9.5 15 14" />
      <path d="M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3" />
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
      <path
        fill="none"
        d="M22.88 9.79 L22.88 14.21 L19.86 14.96 L19.65 15.47 L21.25 18.13 L18.13 21.25 L15.47 19.65 L14.96 19.86 L14.21 22.88 L9.79 22.88 L9.04 19.86 L8.53 19.65 L5.87 21.25 L2.75 18.13 L4.35 15.47 L4.14 14.96 L1.12 14.21 L1.12 9.79 L4.14 9.04 L4.35 8.53 L2.75 5.87 L5.87 2.75 L8.53 4.35 L9.04 4.14 L9.79 1.12 L14.21 1.12 L14.96 4.14 L15.47 4.35 L18.13 2.75 L21.25 5.87 L19.65 8.53 L19.86 9.04 Z"
      />
      <circle cx="12" cy="12" r="3.3" fill="none" />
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
  userBlocked: (
    <>
      <circle cx="12" cy="8.6" r="3.7" />
      <path d="M4.8 20c.6-3.7 3.6-5.6 7.2-5.6s6.6 1.9 7.2 5.6" />
      <path d="M5.2 19.4 18.8 4.6" />
    </>
  ),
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
      <rect
        className="logo-ink"
        x="-38.65"
        y="-38.65"
        width="77.3"
        height="77.3"
        rx="6"
        transform="translate(59 36.4) scale(1 0.542) rotate(45)"
      />
      <rect
        className="logo-paper"
        x="-33.1"
        y="-33.1"
        width="66.2"
        height="66.2"
        rx="3.4"
        transform="translate(59 36.4) scale(1 0.52) rotate(45)"
      />
      <g className="logo-ink">
        <path d="M6.8 38.6 56.2 66.4Q59 68 61.8 66.4L111.2 38.6V49.1L61.8 77Q59 78.6 56.2 77L6.8 49.1Z" />
        <rect x="9.3" y="44" width="7" height="53" rx="3.5" />
        <rect x="101.7" y="44" width="7" height="53" rx="3.5" />
        <rect x="55.4" y="72" width="7.2" height="43.2" rx="3.6" />
      </g>
      <circle className="logo-ring" cx="60" cy="38.9" r="17" strokeWidth="2.8" />
      <g transform="translate(60 38.9) rotate(-22)">
        <g className="logo-halo" strokeWidth="2.2" strokeLinejoin="round">
          <g transform="translate(-5 0)">
            <rect x="-2.95" y="-22.4" width="1.3" height="9.2" rx="0.65" />
            <rect x="-0.65" y="-22.4" width="1.3" height="9.2" rx="0.65" />
            <rect x="1.65" y="-22.4" width="1.3" height="9.2" rx="0.65" />
            <path d="M-2.95-15.6C-2.95-13.4-2.05-12.4-1.5-11.9C-1.33-11.7-1.25-11.35-1.25-10.9V8.95C-1.25 9.65-0.69 10.2 0 10.2C0.69 10.2 1.25 9.65 1.25 8.95V-10.9C1.25-11.35 1.33-11.7 1.5-11.9C2.05-12.4 2.95-13.4 2.95-15.6Z" />
          </g>
          <g transform="translate(8.8 0)">
            <ellipse cx="0" cy="-15.2" rx="4.8" ry="6.2" />
            <rect x="-1.25" y="-12.3" width="2.5" height="22.5" rx="1.25" />
          </g>
        </g>
        <g className="logo-ink">
          <g transform="translate(-5 0)">
            <rect x="-2.95" y="-22.4" width="1.3" height="9.2" rx="0.65" />
            <rect x="-0.65" y="-22.4" width="1.3" height="9.2" rx="0.65" />
            <rect x="1.65" y="-22.4" width="1.3" height="9.2" rx="0.65" />
            <path d="M-2.95-15.6C-2.95-13.4-2.05-12.4-1.5-11.9C-1.33-11.7-1.25-11.35-1.25-10.9V8.95C-1.25 9.65-0.69 10.2 0 10.2C0.69 10.2 1.25 9.65 1.25 8.95V-10.9C1.25-11.35 1.33-11.7 1.5-11.9C2.05-12.4 2.95-13.4 2.95-15.6Z" />
          </g>
          <g transform="translate(8.8 0)">
            <ellipse cx="0" cy="-15.2" rx="4.8" ry="6.2" />
            <rect x="-1.25" y="-12.3" width="2.5" height="22.5" rx="1.25" />
          </g>
        </g>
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
  kind = "image",
}: {
  name: string;
  color: string;
  size?: number;
  ring?: boolean;
  src?: string | null;
  kind?: "image" | "video" | "gif";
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
      {src ? (
        kind === "video" ? (
          <video className="avatar-media" src={src} autoPlay muted loop playsInline aria-hidden="true" />
        ) : (
          <img src={src} alt="" />
        )
      ) : (
        initials
      )}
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
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={26} />
      </span>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  );
}
