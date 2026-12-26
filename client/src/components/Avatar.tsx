import React from 'react';
import {
  AVATAR_COLORS,
  type AvatarAccessory,
  type AvatarConfig,
  type AvatarExtra,
  type AvatarEyes,
  type AvatarMouth,
  type AvatarShape,
} from '@skribbl/shared';
import { Shuffle, ChevronLeft, ChevronRight } from 'lucide-react';

export const AVATAR_SHAPES: AvatarShape[] = ['squircle', 'pebble', 'arch', 'cloud', 'diamond', 'capsule'];
export const AVATAR_EYES: AvatarEyes[] = ['dots', 'happy', 'wink', 'sleepy', 'sparkle', 'wide', 'determined', 'glasses-eyes'];
export const AVATAR_MOUTHS: AvatarMouth[] = ['smile', 'grin', 'cat', 'o', 'smirk', 'tongue', 'mustache', 'flat'];
export const AVATAR_ACCESSORIES: AvatarAccessory[] = ['none', 'beret', 'crown', 'headphones', 'sprout', 'beanie', 'visor', 'bowtie', 'halo'];
export const AVATAR_EXTRAS: AvatarExtra[] = ['none', 'blush', 'glasses', 'freckles', 'monocle', 'bandaid'];

export function randomAvatar(): AvatarConfig {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
  return {
    shape: pick(AVATAR_SHAPES),
    color: pick(AVATAR_COLORS),
    eyes: pick(AVATAR_EYES),
    mouth: pick(AVATAR_MOUTHS),
    accessory: pick(AVATAR_ACCESSORIES),
    extra: pick(AVATAR_EXTRAS),
  };
}

function renderShape(shape: AvatarShape, color: string) {
  const common = { fill: color, stroke: '#1B1B24', strokeWidth: 4, strokeLinejoin: 'round' as const };
  switch (shape) {
    case 'pebble':
      return <path d="M50 18 C74 16, 86 36, 83 59 C80 80, 66 86, 48 85 C28 84, 15 72, 17 50 C19 29, 31 20, 50 18 Z" {...common} />;
    case 'arch':
      return <path d="M22 82 L22 48 C22 28, 34 18, 50 18 C66 18, 78 28, 78 48 L78 82 Q78 85 73 85 L27 85 Q22 85 22 82 Z" {...common} />;
    case 'cloud':
      return (
        <path
          d="M28 82 C16 82, 12 69, 20 60 C16 49, 22 36, 33 35 C36 22, 49 17, 59 23 C69 19, 79 27, 78 39 C88 45, 88 59, 80 65 C84 75, 76 83, 66 82 Z"
          {...common}
        />
      );
    case 'diamond':
      return (
        <path
          d="M50 16 Q56 16 61 22 L81 45 Q86 51 81 58 L61 81 Q56 86 50 86 Q44 86 39 81 L19 58 Q14 51 19 45 L39 22 Q44 16 50 16 Z"
          {...common}
        />
      );
    case 'capsule':
      return <rect x="21" y="17" width="58" height="69" rx="29" {...common} />;
    case 'squircle':
    default:
      return <rect x="19" y="19" width="62" height="64" rx="20" {...common} />;
  }
}

function renderEyes(eyes: AvatarEyes) {
  const ink = '#1B1B24';
  switch (eyes) {
    case 'happy':
      return (
        <g fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round">
          <path d="M33 50 Q38 43 43 50" />
          <path d="M57 50 Q62 43 67 50" />
        </g>
      );
    case 'wink':
      return (
        <g>
          <circle cx="38" cy="49" r="4.5" fill={ink} />
          <circle cx="36.5" cy="47.2" r="1.5" fill="#FFF" />
          <path d="M56 50 Q62 44 68 50" fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case 'sleepy':
      return (
        <g fill="none" stroke={ink} strokeWidth="3.8" strokeLinecap="round">
          <path d="M32 49 Q38 54 44 49" />
          <path d="M56 49 Q62 54 68 49" />
        </g>
      );
    case 'sparkle':
      return (
        <g>
          <circle cx="38" cy="49" r="6" fill="#FFF" stroke={ink} strokeWidth="3" />
          <circle cx="38.5" cy="49.5" r="3.4" fill={ink} />
          <circle cx="36.8" cy="47.5" r="1.6" fill="#FFF" />
          <circle cx="62" cy="49" r="6" fill="#FFF" stroke={ink} strokeWidth="3" />
          <circle cx="62.5" cy="49.5" r="3.4" fill={ink} />
          <circle cx="60.8" cy="47.5" r="1.6" fill="#FFF" />
        </g>
      );
    case 'wide':
      return (
        <g>
          <ellipse cx="38" cy="48" rx="7" ry="8" fill="#FFF" stroke={ink} strokeWidth="3" />
          <circle cx="39" cy="48" r="3" fill={ink} />
          <ellipse cx="62" cy="48" rx="7" ry="8" fill="#FFF" stroke={ink} strokeWidth="3" />
          <circle cx="61" cy="48" r="3" fill={ink} />
        </g>
      );
    case 'determined':
      return (
        <g>
          <circle cx="38" cy="51" r="4.2" fill={ink} />
          <circle cx="62" cy="51" r="4.2" fill={ink} />
          <path d="M30 42 L44 46" stroke={ink} strokeWidth="4" strokeLinecap="round" />
          <path d="M70 42 L56 46" stroke={ink} strokeWidth="4" strokeLinecap="round" />
        </g>
      );
    case 'glasses-eyes':
      return (
        <g>
          <rect x="33" y="45" width="10" height="8" rx="4" fill={ink} />
          <rect x="57" y="45" width="10" height="8" rx="4" fill={ink} />
          <circle cx="36" cy="47.5" r="1.5" fill="#FFF" />
          <circle cx="60" cy="47.5" r="1.5" fill="#FFF" />
        </g>
      );
    case 'dots':
    default:
      return (
        <g>
          <circle cx="38" cy="49" r="4.8" fill={ink} />
          <circle cx="36.5" cy="47.5" r="1.5" fill="#FFF" />
          <circle cx="62" cy="49" r="4.8" fill={ink} />
          <circle cx="60.5" cy="47.5" r="1.5" fill="#FFF" />
        </g>
      );
  }
}

function renderMouth(mouth: AvatarMouth) {
  const ink = '#1B1B24';
  switch (mouth) {
    case 'grin':
      return (
        <g>
          <path d="M38 61 Q50 75 62 61 Z" fill="#FFF" stroke={ink} strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M40 65 L60 65" stroke={ink} strokeWidth="2" />
        </g>
      );
    case 'cat':
      return (
        <path
          d="M40 63 Q45 69 50 63 Q55 69 60 63"
          fill="none"
          stroke={ink}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'o':
      return <circle cx="50" cy="64" r="5" fill="#FF8FAB" stroke={ink} strokeWidth="3.2" />;
    case 'smirk':
      return <path d="M42 65 Q53 66 60 60" fill="none" stroke={ink} strokeWidth="3.8" strokeLinecap="round" />;
    case 'tongue':
      return (
        <g>
          <path d="M40 62 Q50 67 60 62" fill="none" stroke={ink} strokeWidth="3.6" strokeLinecap="round" />
          <path d="M46 64 C46 73, 55 73, 55 64 Z" fill="#FF595E" stroke={ink} strokeWidth="2.8" />
        </g>
      );
    case 'mustache':
      return (
        <path
          d="M34 65 Q41 58 50 63 Q59 58 66 65 Q59 70 50 66 Q41 70 34 65 Z"
          fill={ink}
        />
      );
    case 'flat':
      return <path d="M41 64 L59 64" stroke={ink} strokeWidth="3.8" strokeLinecap="round" />;
    case 'smile':
    default:
      return <path d="M40 61 Q50 71 60 61" fill="none" stroke={ink} strokeWidth="3.8" strokeLinecap="round" />;
  }
}

function renderExtra(extra: AvatarExtra) {
  switch (extra) {
    case 'blush':
      return (
        <g opacity="0.7">
          <ellipse cx="29" cy="57" rx="5.5" ry="3.2" fill="#FF8FAB" />
          <ellipse cx="71" cy="57" rx="5.5" ry="3.2" fill="#FF8FAB" />
        </g>
      );
    case 'glasses':
      return (
        <g fill="rgba(255,255,255,0.28)" stroke="#1B1B24" strokeWidth="3.2">
          <circle cx="38" cy="49" r="10.5" />
          <circle cx="62" cy="49" r="10.5" />
          <path d="M48.5 49 L51.5 49" strokeLinecap="round" />
        </g>
      );
    case 'freckles':
      return (
        <g fill="#1B1B24" opacity="0.55">
          <circle cx="29" cy="56" r="1.6" />
          <circle cx="33" cy="59" r="1.6" />
          <circle cx="26" cy="60" r="1.6" />
          <circle cx="71" cy="56" r="1.6" />
          <circle cx="67" cy="59" r="1.6" />
          <circle cx="74" cy="60" r="1.6" />
        </g>
      );
    case 'monocle':
      return (
        <g>
          <circle cx="62" cy="49" r="11" fill="rgba(255,255,255,0.22)" stroke="#FFB703" strokeWidth="3.2" />
          <path d="M73 51 Q77 62 72 74" fill="none" stroke="#FFB703" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'bandaid':
      return (
        <g transform="rotate(-18 70 60)">
          <rect x="61" y="55" width="17" height="9" rx="4" fill="#FDE68A" stroke="#1B1B24" strokeWidth="2.4" />
          <circle cx="67" cy="59.5" r="0.9" fill="#92400E" />
          <circle cx="72" cy="59.5" r="0.9" fill="#92400E" />
        </g>
      );
    case 'none':
    default:
      return null;
  }
}

function renderAccessory(accessory: AvatarAccessory) {
  const ink = '#1B1B24';
  switch (accessory) {
    case 'beret':
      return (
        <g>
          <ellipse cx="47" cy="21" rx="22" ry="9" transform="rotate(-10 47 21)" fill="#FF595E" stroke={ink} strokeWidth="3.5" />
          <rect x="43" y="9" width="6" height="6" rx="3" transform="rotate(-10 46 12)" fill="#FF595E" stroke={ink} strokeWidth="2.8" />
        </g>
      );
    case 'crown':
      return (
        <path
          d="M32 23 L29 9 L41 16 L50 6 L59 16 L71 9 L68 23 Z"
          fill="#FFB703"
          stroke={ink}
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
      );
    case 'headphones':
      return (
        <g>
          <path d="M18 47 C18 14, 82 14, 82 47" fill="none" stroke={ink} strokeWidth="6" strokeLinecap="round" />
          <path d="M18 47 C18 14, 82 14, 82 47" fill="none" stroke="#F8FAFC" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="11" y="40" width="12" height="22" rx="6" fill="#FF595E" stroke={ink} strokeWidth="3.2" />
          <rect x="77" y="40" width="12" height="22" rx="6" fill="#FF595E" stroke={ink} strokeWidth="3.2" />
        </g>
      );
    case 'sprout':
      return (
        <g>
          <path d="M50 22 Q50 11 50 10" stroke={ink} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M50 12 C40 4, 34 12, 42 16 Q47 17 50 12 Z" fill="#10B981" stroke={ink} strokeWidth="2.8" />
          <path d="M50 12 C60 4, 66 12, 58 16 Q53 17 50 12 Z" fill="#34D399" stroke={ink} strokeWidth="2.8" />
        </g>
      );
    case 'beanie':
      return (
        <g>
          <path d="M23 30 C23 11, 77 11, 77 30 Z" fill="#7C3AED" stroke={ink} strokeWidth="3.4" />
          <rect x="20" y="25" width="60" height="10" rx="5" fill="#FDE047" stroke={ink} strokeWidth="3.2" />
          <circle cx="50" cy="10" r="6" fill="#FDE047" stroke={ink} strokeWidth="3" />
        </g>
      );
    case 'visor':
      return (
        <g>
          <path d="M22 33 Q50 26 78 33 L82 40 Q50 32 18 40 Z" fill="#06B6D4" stroke={ink} strokeWidth="3.2" strokeLinejoin="round" />
        </g>
      );
    case 'bowtie':
      return (
        <g>
          <path d="M50 82 L35 74 L35 90 Z" fill="#FF595E" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
          <path d="M50 82 L65 74 L65 90 Z" fill="#FF595E" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
          <circle cx="50" cy="82" r="4.5" fill="#FFB703" stroke={ink} strokeWidth="2.8" />
        </g>
      );
    case 'halo':
      return (
        <ellipse cx="50" cy="10" rx="22" ry="5.5" fill="none" stroke="#FFB703" strokeWidth="4.2" />
      );
    case 'none':
    default:
      return null;
  }
}

export const Avatar: React.FC<{
  avatar: AvatarConfig;
  size?: number;
  className?: string;
  title?: string;
}> = ({ avatar, size = 48, className = '', title }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`avatar-svg ${className}`}
      role="img"
      aria-label={title ?? 'Player avatar'}
    >
      {/* Subtle studio shadow underneath */}
      <ellipse cx="50" cy="91" rx="26" ry="5" fill="rgba(27,27,36,0.14)" />
      {renderShape(avatar.shape, avatar.color)}
      {/* Tiny glossy paper-sticker highlight */}
      <path
        d="M30 33 Q33 27 41 27"
        fill="none"
        stroke="rgba(255,255,255,0.48)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {renderExtra(avatar.extra)}
      {renderEyes(avatar.eyes)}
      {renderMouth(avatar.mouth)}
      {renderAccessory(avatar.accessory)}
    </svg>
  );
};

interface CycleRowProps<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (next: T) => void;
}

function CycleRow<T extends string>({ label, value, options, onChange }: CycleRowProps<T>) {
  const idx = Math.max(0, options.indexOf(value));
  const step = (delta: number) => {
    const nextIdx = (idx + delta + options.length) % options.length;
    onChange(options[nextIdx]);
  };
  return (
    <div className="avatar-cycle">
      <button type="button" className="icon-btn-sm" onClick={() => step(-1)} aria-label={`Previous ${label}`}>
        <ChevronLeft size={16} strokeWidth={3} />
      </button>
      <div className="avatar-cycle-label">
        <span className="muted-tiny">{label}</span>
        <strong>{value.replace('-', ' ')}</strong>
      </div>
      <button type="button" className="icon-btn-sm" onClick={() => step(1)} aria-label={`Next ${label}`}>
        <ChevronRight size={16} strokeWidth={3} />
      </button>
    </div>
  );
}

export const AvatarBuilder: React.FC<{
  avatar: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
}> = ({ avatar, onChange }) => {
  return (
    <div className="avatar-builder">
      <div className="avatar-preview-wrap">
        <div className="avatar-stage">
          <Avatar avatar={avatar} size={132} />
        </div>
        <button
          type="button"
          className="btn-pill btn-paper shuffle-btn"
          onClick={() => onChange(randomAvatar())}
          title="Randomize avatar"
        >
          <Shuffle size={15} strokeWidth={2.5} />
          Randomize
        </button>
      </div>

      <div className="avatar-controls">
        <div className="swatch-row" role="group" aria-label="Avatar color">
          {AVATAR_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`swatch ${avatar.color === c ? 'active' : ''}`}
              style={{ backgroundColor: c }}
              onClick={() => onChange({ ...avatar, color: c })}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>

        <div className="cycle-grid">
          <CycleRow label="Shape" value={avatar.shape} options={AVATAR_SHAPES} onChange={(shape) => onChange({ ...avatar, shape })} />
          <CycleRow label="Eyes" value={avatar.eyes} options={AVATAR_EYES} onChange={(eyes) => onChange({ ...avatar, eyes })} />
          <CycleRow label="Mouth" value={avatar.mouth} options={AVATAR_MOUTHS} onChange={(mouth) => onChange({ ...avatar, mouth })} />
          <CycleRow label="Hat / Gear" value={avatar.accessory} options={AVATAR_ACCESSORIES} onChange={(accessory) => onChange({ ...avatar, accessory })} />
          <CycleRow label="Detail" value={avatar.extra} options={AVATAR_EXTRAS} onChange={(extra) => onChange({ ...avatar, extra })} />
        </div>
      </div>
    </div>
  );
};
