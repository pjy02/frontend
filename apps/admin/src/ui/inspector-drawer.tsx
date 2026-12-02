import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { cn } from "@workspace/ui/lib/utils";
import type React from "react";
import { useEffect, useState } from "react";

export interface InspectorDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerBadge?: React.ReactNode;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Responsive Inspector Drawer:
 * - Desktop (>= md): Right-docked 460px panel with crisp hairline divider
 * - Mobile (< md): Bottom sheet capped at 88dvh with drag handle affordance
 */
export function InspectorDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  headerBadge,
  headerActions,
  footer,
  children,
  className,
}: InspectorDrawerProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);

  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetContent
        className={cn(
          "gap-0 border-border bg-card p-0 text-card-foreground shadow-2xl",
          isMobile
            ? "max-h-[88dvh] rounded-t-xl border-t"
            : "w-full border-l sm:max-w-[460px]",
          className
        )}
        side={isMobile ? "bottom" : "right"}
      >
        {isMobile ? (
          <div className="flex justify-center pt-2 pb-1">
            <span
              aria-hidden="true"
              className="h-1 w-9 rounded-full bg-border"
            />
          </div>
        ) : null}

        <SheetHeader className="border-border border-b px-4 py-3.5 pr-10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle className="truncate font-semibold text-[15px] tracking-[-0.015em]">
                  {title}
                </SheetTitle>
                {headerBadge}
              </div>
              {subtitle ? (
                <SheetDescription className="truncate font-mono text-[12px] text-muted-foreground">
                  {subtitle}
                </SheetDescription>
              ) : null}
            </div>
            {headerActions ? (
              <div className="flex shrink-0 items-center gap-1.5">
                {headerActions}
              </div>
            ) : null}
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {children}
        </div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2 border-border border-t bg-muted/25 px-4 py-3">
            {footer}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
