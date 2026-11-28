import type { Table } from "@tanstack/react-table";
import { Button } from "@workspace/ui/components/button";
import { useMotionProfile } from "@workspace/ui/components/motion-profile";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { ProTableVariant } from "./view-preferences";

interface PaginationProps<TData> {
  table: Table<TData>;
  total?: number;
  motionEnabled?: boolean;
  variant?: ProTableVariant;
}

export function Pagination<TData>({
  table,
  total,
  motionEnabled = false,
  variant = "default",
}: PaginationProps<TData>) {
  const { t } = useTranslation("components");
  const isLinear = variant === "linear";
  const preset = useMotionProfile()?.presets.pagination;
  const pageIndex = table.getState().pagination.pageIndex;
  const previousPageRef = useRef(pageIndex);
  const direction = pageIndex >= previousPageRef.current ? 1 : -1;
  const pageCount = Math.max(table.getPageCount(), 1);
  const pageSize = table.getState().pagination.pageSize;
  const start = total ? pageIndex * pageSize + 1 : 0;
  const end = total ? Math.min((pageIndex + 1) * pageSize, total) : 0;

  useEffect(() => {
    previousPageRef.current = pageIndex;
  }, [pageIndex]);

  return (
    <div
      className="admin-pagination flex items-center justify-between gap-2 px-1"
      data-variant={variant}
    >
      <div
        aria-live="polite"
        className={
          isLinear
            ? "whitespace-nowrap text-muted-foreground text-xs tabular-nums"
            : "whitespace-nowrap text-muted-foreground text-sm"
        }
      >
        {total !== undefined
          ? t("pagination.rangeInfo", "{{start}}–{{end}} of {{total}}", {
              start,
              end,
              total,
            })
          : t("pagination.pageInfo", "Page {{page}} of {{total}}", {
              page: pageIndex + 1,
              total: pageCount,
            })}
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        <div className="admin-pagination__page-size hidden items-center gap-2 sm:flex">
          <p
            className={
              isLinear
                ? "whitespace-nowrap text-muted-foreground text-xs"
                : "whitespace-nowrap text-muted-foreground text-sm"
            }
          >
            {t("pagination.rowsPerPage", "Rows per page")}
          </p>
          <Select
            onValueChange={(value) => {
              table.setPageSize(Number(value));
            }}
            value={`${table.getState().pagination.pageSize}`}
          >
            <SelectTrigger
              className={
                isLinear
                  ? "h-7 w-[68px] rounded-[5px] text-xs"
                  : "h-8 w-[72px] rounded-lg"
              }
            >
              <SelectValue placeholder={table.getState().pagination.pageSize} />
            </SelectTrigger>
            <SelectContent side="top">
              {[10, 20, 50, 100].map((pageSize) => (
                <SelectItem key={pageSize} value={`${pageSize}`}>
                  {pageSize}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-0.5 sm:gap-1">
          <Button
            aria-label={t("pagination.previous", "Go to previous page")}
            className={
              isLinear ? "size-7 rounded-[5px]" : "size-8 rounded-full"
            }
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
            size="icon"
            variant="ghost"
          >
            <ChevronLeftIcon className="size-4" />
          </Button>
          <span
            className={
              isLinear
                ? "relative grid min-w-14 overflow-hidden text-center font-medium text-xs tabular-nums sm:min-w-16"
                : "relative grid min-w-16 overflow-hidden text-center font-medium text-sm sm:min-w-20"
            }
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                animate={{ opacity: 1, x: 0 }}
                exit={
                  motionEnabled
                    ? { opacity: 0, x: direction * -(preset?.distance ?? 6) }
                    : undefined
                }
                initial={
                  motionEnabled
                    ? { opacity: 0, x: direction * (preset?.distance ?? 6) }
                    : false
                }
                key={pageIndex}
                transition={
                  motionEnabled
                    ? (preset?.transition ?? { duration: 0.16 })
                    : { duration: 0 }
                }
              >
                {pageIndex + 1} / {pageCount}
              </motion.span>
            </AnimatePresence>
          </span>
          <Button
            aria-label={t("pagination.next", "Go to next page")}
            className={
              isLinear ? "size-7 rounded-[5px]" : "size-8 rounded-full"
            }
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
            size="icon"
            variant="ghost"
          >
            <ChevronRightIcon className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
