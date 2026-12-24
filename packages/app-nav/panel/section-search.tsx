"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

interface SectionSearchProps {
  label: string;
  clearLabel: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
}

export function SectionSearch({
  label,
  clearLabel,
  value,
  onChange,
  onClose,
}: SectionSearchProps): React.JSX.Element {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => inputRef.current?.focus(), []);

  return (
    <div className="relative px-2 pb-1">
      <label className="sr-only" htmlFor={inputId}>{label}</label>
      <input
        ref={inputRef}
        id={inputId}
        type="search"
        value={value}
        placeholder={label}
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            onClose();
          }
        }}
        className="h-8 w-full rounded-md border border-sidebar-border bg-background px-2 pr-8 text-sm outline-hidden placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
      />
      <button
        type="button"
        aria-label={clearLabel}
        title={clearLabel}
        onClick={onClose}
        className="absolute right-3 top-1 flex cursor-pointer size-6 items-center justify-center rounded-md"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}
