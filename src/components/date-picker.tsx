import { useState } from "react";
import { CalendarIcon, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";

const toDate = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};
const toDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** Picks a calendar day and reports it as YYYY-MM-DD. */
export function DatePicker({
  id,
  value,
  onChange,
  placeholder,
  minDay,
  maxDay,
  clearable,
  className,
  invalid,
}: {
  id?: string;
  value: string | undefined;
  onChange: (day: string | undefined) => void;
  placeholder: string;
  minDay?: string;
  maxDay?: string;
  clearable?: boolean;
  className?: string;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const thisYear = new Date().getFullYear();
  const start = minDay ? toDate(minDay) : new Date(thisYear - 5, 0, 1);
  const end = maxDay ? toDate(maxDay) : new Date(thisYear + 15, 11, 31);

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={invalid || undefined}
            className={cn(
              "h-10 w-full justify-start bg-card text-left font-normal",
              !value && "text-muted-foreground",
              invalid && "border-destructive",
            )}
          >
            <CalendarIcon aria-hidden />
            {value ? formatDay(value) : <span>{placeholder}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            captionLayout="dropdown"
            startMonth={start}
            endMonth={end}
            disabled={[{ before: start }, { after: end }]}
            {...(value ? { selected: toDate(value), defaultMonth: toDate(value) } : { defaultMonth: start > new Date() ? start : new Date() })}
            onSelect={(date) => {
              onChange(date ? toDay(date) : undefined);
              if (date) setOpen(false);
            }}
            className="pointer-events-auto p-3"
          />
        </PopoverContent>
      </Popover>
      {clearable && value ? (
        <Button type="button" variant="ghost" size="icon" aria-label="Clear date" onClick={() => onChange(undefined)}>
          <X aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}
