import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";

/** A search box that reports what was typed after a short pause. */
export function SearchInput({
  value,
  onChange,
  placeholder,
  label,
  autoFocus,
  onEnter,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  autoFocus?: boolean;
  /** Enter (which a handheld scanner sends after a code). Resolve true to clear the box. */
  onEnter?: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(value);
  const emitted = useRef(value);

  useEffect(() => {
    // Follow outside changes (such as Back), but not echoes of our own typing.
    if (value !== emitted.current) {
      emitted.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === emitted.current) return;
    const timer = setTimeout(() => {
      emitted.current = text;
      onChange(text);
    }, 300);
    return () => clearTimeout(timer);
  }, [text, onChange]);

  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        autoFocus={autoFocus}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          const entered = text.trim();
          if (event.key !== "Enter" || !onEnter || !entered) return;
          event.preventDefault();
          void onEnter(entered).then((clear) => {
            if (!clear) return;
            emitted.current = "";
            setText("");
            onChange("");
          });
        }}
        className="h-10 bg-card pl-9"
      />
    </div>
  );
}
