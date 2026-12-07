import { Button } from "@workspace/ui/components/button";
import { FormControl, useFormField } from "@workspace/ui/components/form";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { Check, ChevronsUpDown } from "lucide-react";
import { useId, useRef, useState } from "react";
import { inventorySearchTerm } from "@/utils/inventory-search";

type Option<T> = { value: T; label: string; detail?: string };

export function NodeOptionPicker<T extends string | number>({
  disabled,
  emptyLabel,
  onBlur,
  onSelect,
  options,
  placeholder,
  registerTrigger,
  searchLabel,
  value,
}: {
  disabled?: boolean;
  emptyLabel?: string;
  onBlur: () => void;
  onSelect: (value: T) => void;
  options: Option<T>[];
  placeholder: string;
  registerTrigger: (element: HTMLButtonElement | null) => void;
  searchLabel?: string;
  value?: T;
}) {
  const panelId = useId();
  const valueId = useId();
  const { error, formDescriptionId, formMessageId } = useFormField();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const expanded = open && !disabled;
  const selected = options.find((option) => option.value === value);
  const term = inventorySearchTerm(search);
  const visibleOptions = term
    ? options.filter(
        ({ label, detail }) =>
          label.toLowerCase().includes(term) ||
          detail?.toLowerCase().includes(term)
      )
    : options;

  return (
    <div className="min-w-0">
      <FormControl
        aria-describedby={`${valueId} ${formDescriptionId}${error ? ` ${formMessageId}` : ""}`}
      >
        <Button
          aria-controls={expanded ? panelId : undefined}
          aria-expanded={expanded}
          className="h-auto min-h-11 w-full justify-between whitespace-normal py-2 text-left text-base sm:text-sm"
          disabled={disabled}
          onBlur={onBlur}
          onClick={() => {
            setSearch("");
            setOpen(!open);
          }}
          ref={(element) => {
            trigger.current = element;
            registerTrigger(element);
          }}
          type="button"
          variant="outline"
        >
          <span
            className={cn(
              "wrap-anywhere min-w-0",
              !selected && "text-muted-foreground"
            )}
            id={valueId}
          >
            {selected?.label || placeholder}{" "}
            {selected?.detail && (
              <span className="block text-muted-foreground text-xs">
                {selected.detail}
              </span>
            )}
          </span>
          <ChevronsUpDown aria-hidden="true" className="shrink-0 opacity-60" />
        </Button>
      </FormControl>
      {expanded && (
        <div
          className="mt-2 grid gap-2 rounded-lg border bg-muted/30 p-2"
          id={panelId}
        >
          {searchLabel && (
            <Input
              aria-label={searchLabel}
              autoComplete="off"
              className="h-11 bg-background"
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              placeholder={searchLabel}
              type="search"
              value={search}
            />
          )}
          {visibleOptions.length ? (
            <ul className="grid max-h-60 gap-1 overflow-y-auto overscroll-contain">
              {visibleOptions.map((option) => (
                <li className="min-w-0" key={option.value}>
                  <Button
                    aria-pressed={option.value === value}
                    className="h-auto min-h-11 w-full justify-between whitespace-normal px-2 py-2 text-left aria-pressed:bg-accent"
                    onClick={() => {
                      if (option.value !== value) onSelect(option.value);
                      setOpen(false);
                      trigger.current?.focus();
                    }}
                    type="button"
                    variant="ghost"
                  >
                    <span className="wrap-anywhere min-w-0">
                      {option.label}{" "}
                      {option.detail && (
                        <span className="block text-muted-foreground text-xs">
                          {option.detail}
                        </span>
                      )}
                    </span>
                    {option.value === value && (
                      <Check aria-hidden="true" className="shrink-0" />
                    )}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p
              className="px-2 py-3 text-muted-foreground text-sm"
              role="status"
            >
              {emptyLabel}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
