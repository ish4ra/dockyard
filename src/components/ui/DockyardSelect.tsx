import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search } from 'lucide-react';

export interface DockyardSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  colorDot?: string;
  group?: string;
}

export interface DockyardSelectProps {
  value: string;
  options: DockyardSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  createActionLabel?: string;
  onCreateAction?: () => void;
  className?: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
  placement?: 'auto' | 'bottom' | 'top';
  maxHeightClass?: string;
  accentLabel?: boolean;
}

export const DockyardSelect: React.FC<DockyardSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select...',
  searchable = false,
  searchPlaceholder = 'Filter...',
  createActionLabel,
  onCreateAction,
  className = '',
  buttonClassName = '',
  align = 'left',
  placement = 'auto',
  maxHeightClass = 'max-h-56',
  accentLabel = false,
}) => {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(placement === 'top');
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.subtitle && o.subtitle.toLowerCase().includes(q)) ||
        (o.group && o.group.toLowerCase().includes(q)),
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const currentIdx = options.findIndex((o) => o.value === value);
    setHighlightIdx(currentIdx >= 0 ? currentIdx : 0);

    if (placement === 'top') {
      setOpenUpward(true);
    } else if (placement === 'bottom') {
      setOpenUpward(false);
    } else if (rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow);
    }

    if (searchable) {
      setTimeout(() => searchRef.current?.focus(), 10);
    }

    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, options, value, searchable, placement]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[highlightIdx];
      if (target) {
        onChange(target.value);
        setOpen(false);
      }
    }
  };

  // Group filtered options while preserving order
  const grouped = useMemo(() => {
    const groups: Array<{ groupName?: string; items: Array<{ opt: DockyardSelectOption; flatIdx: number }> }> = [];
    const map = new Map<string, { groupName?: string; items: Array<{ opt: DockyardSelectOption; flatIdx: number }> }>();
    filtered.forEach((opt, flatIdx) => {
      const key = opt.group || '__default__';
      let bucket = map.get(key);
      if (!bucket) {
        bucket = { groupName: opt.group, items: [] };
        map.set(key, bucket);
        groups.push(bucket);
      }
      bucket.items.push({ opt, flatIdx });
    });
    return groups;
  }, [filtered]);

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={handleKeyDown}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`w-full dy-input px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition hover:border-[var(--dy-accent)] ${buttonClassName}`}
        style={{
          borderColor: open ? 'var(--dy-accent)' : 'var(--dy-border)',
          boxShadow: open
            ? '0 0 0 2px color-mix(in srgb, var(--dy-accent) 22%, transparent)'
            : undefined,
        }}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1 text-left">
          {selected?.colorDot && (
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: selected.colorDot }}
            />
          )}
          <span
            className="truncate font-medium"
            style={{
              color: selected
                ? accentLabel
                  ? 'var(--dy-accent)'
                  : 'var(--dy-text)'
                : 'var(--dy-muted)',
            }}
          >
            {selected ? selected.label : placeholder}
          </span>
          {selected?.badge && (
            <span
              className="text-[10px] font-mono px-1.5 py-0.2 rounded shrink-0"
              style={{ background: 'var(--dy-bg)', color: 'var(--dy-muted)' }}
            >
              {selected.badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--dy-muted)' }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} w-full min-w-[200px] rounded-xl border shadow-2xl z-50 overflow-hidden backdrop-blur-xl`}
          style={{
            background: 'var(--dy-card-solid)',
            borderColor: 'var(--dy-border)',
            boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
          }}
        >
          {searchable && (
            <div
              className="p-1.5 border-b flex items-center gap-1.5"
              style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
            >
              <Search className="w-3.5 h-3.5 shrink-0 ml-1" style={{ color: 'var(--dy-muted)' }} />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent outline-none text-xs py-0.5"
                style={{ color: 'var(--dy-text)' }}
              />
            </div>
          )}

          <div className={`${maxHeightClass} overflow-y-auto p-1 space-y-0.5`}>
            {filtered.length === 0 ? (
              <div className="py-4 px-2 text-center text-[11px]" style={{ color: 'var(--dy-muted)' }}>
                No matches
              </div>
            ) : (
              grouped.map((grp, gIdx) => (
                <div key={grp.groupName || gIdx} className="space-y-0.5">
                  {grp.groupName && (
                    <div
                      className="px-2 pt-1.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--dy-muted)' }}
                    >
                      {grp.groupName}
                    </div>
                  )}
                  {grp.items.map(({ opt, flatIdx }) => {
                    const isSelected = opt.value === value;
                    const isHighlighted = flatIdx === highlightIdx;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightIdx(flatIdx)}
                        onClick={() => {
                          onChange(opt.value);
                          setOpen(false);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 text-left transition cursor-pointer"
                        style={{
                          background: isSelected
                            ? 'color-mix(in srgb, var(--dy-accent) 18%, var(--dy-surface))'
                            : isHighlighted
                              ? 'var(--dy-surface)'
                              : 'transparent',
                          color: isSelected ? 'var(--dy-accent)' : 'var(--dy-text)',
                        }}
                      >
                        <span className="flex items-center gap-2 min-w-0 flex-1">
                          {opt.colorDot && (
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ background: opt.colorDot }}
                            />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{opt.label}</span>
                            {opt.subtitle && (
                              <span
                                className="block truncate text-[10px]"
                                style={{ color: 'var(--dy-muted)' }}
                              >
                                {opt.subtitle}
                              </span>
                            )}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {opt.badge && (
                            <span
                              className="text-[10px] font-mono px-1.5 py-0.2 rounded"
                              style={{ background: 'var(--dy-bg)', color: 'var(--dy-muted)' }}
                            >
                              {opt.badge}
                            </span>
                          )}
                          {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {createActionLabel && onCreateAction && (
            <div
              className="p-1 border-t"
              style={{ borderColor: 'var(--dy-border)', background: 'var(--dy-surface)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onCreateAction();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition cursor-pointer hover:opacity-90"
                style={{ color: 'var(--dy-accent)' }}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{createActionLabel}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
