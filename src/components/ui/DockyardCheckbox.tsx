import React from 'react';
import { Check, Minus } from 'lucide-react';

export interface DockyardCheckboxProps {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
  labelClassName?: string;
  title?: string;
  stopPropagation?: boolean;
}

export const DockyardCheckbox: React.FC<DockyardCheckboxProps> = ({
  checked,
  indeterminate = false,
  onChange,
  label,
  disabled = false,
  size = 'sm',
  className = '',
  labelClassName = '',
  title,
  stopPropagation = false,
}) => {
  const boxSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  const iconSize = size === 'md' ? 'w-3 h-3' : 'w-2.5 h-2.5';
  const active = checked || indeterminate;

  const handleToggle = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (stopPropagation) e.stopPropagation();
    if (disabled) return;
    onChange(!checked);
  };

  const control = (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      disabled={disabled}
      title={title}
      onClick={handleToggle}
      className={`${boxSize} shrink-0 rounded-[5px] border inline-flex items-center justify-center transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dy-accent)] disabled:opacity-40 disabled:cursor-not-allowed ${className}`}
      style={{
        background: active ? 'var(--dy-accent)' : 'var(--dy-surface)',
        borderColor: active ? 'var(--dy-accent)' : 'var(--dy-border)',
        color: 'var(--dy-accent-text)',
        boxShadow: active ? '0 0 0 1px color-mix(in srgb, var(--dy-accent) 30%, transparent)' : undefined,
      }}
    >
      {indeterminate ? (
        <Minus className={iconSize} strokeWidth={3} />
      ) : checked ? (
        <Check className={iconSize} strokeWidth={3} />
      ) : null}
    </button>
  );

  if (!label) return control;

  return (
    <div
      onClick={handleToggle}
      className={`inline-flex items-center gap-2 select-none ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${labelClassName}`}
    >
      {control}
      <span className="leading-snug">{label}</span>
    </div>
  );
};
