import React, { useEffect, useState } from 'react';

interface NumericFieldProps {
  value: number;
  min?: number;
  max?: number;
  onCommit: (nextValue: number) => void;
  className?: string;
  ariaLabel?: string;
}

export function NumericField({
  value,
  min = -9999,
  max = 9999,
  onCommit,
  className = '',
  ariaLabel,
}: NumericFieldProps) {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value));
    }
  }, [value, focused]);

  const clampAndCommit = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() === '' || Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, Math.round(parsed)));
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    // Allow empty string, minus sign (if min < 0), or digits while typing
    if (next === '' || (min < 0 && next === '-')) {
      setDraft(next);
      return;
    }
    if (!/^-?\d+$/.test(next)) {
      return;
    }
    setDraft(next);
    const parsed = Number(next);
    if (!Number.isNaN(parsed) && parsed >= min && parsed <= max) {
      onCommit(parsed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      clampAndCommit(draft);
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setDraft(String(value));
      e.currentTarget.blur();
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      value={draft}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onBlur={() => {
        setFocused(false);
        clampAndCommit(draft);
      }}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      className={className}
    />
  );
}
