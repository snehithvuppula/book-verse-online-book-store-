import React from 'react';
import { THEME_OPTIONS, type ThemeId } from '../lib/theme';

interface ThemeSwitcherPillProps {
  theme: ThemeId;
  onChange: (next: ThemeId) => void;
  compact?: boolean;
}

export const ThemeSwitcherPill: React.FC<ThemeSwitcherPillProps> = ({
  theme,
  onChange,
  compact = false,
}) => {
  return (
    <div
      role="group"
      aria-label="Theme switcher"
      className="inline-flex items-center gap-1 p-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0"
    >
      {THEME_OPTIONS.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            title={opt.name}
            onClick={() => onChange(opt.id)}
            className={`inline-flex items-center gap-1.5 rounded-full text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              compact ? 'px-2.5 py-1' : 'px-3 py-1'
            } ${
              active
                ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-sm border border-[var(--border-subtle)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
              style={{
                background: `linear-gradient(135deg, ${opt.swatchPrimary} 45%, ${opt.swatchAccent} 55%)`,
              }}
            />
            <span className={compact ? 'hidden sm:inline' : ''}>{opt.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
};
