"use client";

import { useEffect, useId, useRef, useState } from "react";
import { inputClass } from "@/components/ui";

export type LocationValue = {
  label: string;
  lat: number | null;
  lng: number | null;
};

type Suggestion = { label: string; lat: number; lng: number };

export function LocationAutocomplete({
  id,
  value,
  onChange,
  placeholder = "Atlanta, Georgia, USA",
  required,
}: {
  id?: string;
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const query = value.label.trim();
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setLoading(true);
      void fetch(`/api/location/suggest?q=${encodeURIComponent(query)}`)
        .then((r) => r.json())
        .then((data: { ok?: boolean; suggestions?: Suggestion[] }) => {
          setSuggestions(data.suggestions ?? []);
          setOpen(true);
        })
        .catch(() => setSuggestions([]))
        .finally(() => setLoading(false));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [value.label]);

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <input
        id={id}
        className={inputClass}
        value={value.label}
        required={required}
        autoComplete="off"
        placeholder={placeholder}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open && suggestions.length > 0}
        onChange={(event) =>
          onChange({ label: event.target.value, lat: null, lng: null })
        }
        onFocus={() => {
          if (suggestions.length) setOpen(true);
        }}
      />
      {loading ? <p className="mt-1 text-[11px] text-muted">Searching places…</p> : null}
      {open && suggestions.length > 0 ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-white/12 bg-[#0f0f13]/95 py-1 shadow-xl backdrop-blur-xl"
        >
          {suggestions.map((item) => (
            <li key={`${item.label}-${item.lat}-${item.lng}`}>
              <button
                type="button"
                role="option"
                className="block w-full px-3 py-2.5 text-left text-sm text-[#E5E7EB] transition hover:bg-[#C81D48]/15 hover:text-white"
                onClick={() => {
                  onChange({ label: item.label, lat: item.lat, lng: item.lng });
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
