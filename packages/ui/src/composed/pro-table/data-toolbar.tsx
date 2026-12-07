"use client";

import type { Table } from "@tanstack/react-table";
import { Button } from "@workspace/ui/components/button";
import {
  ColumnFilter,
  type IParams,
} from "@workspace/ui/composed/pro-table/column-filter";
import { ColumnToggle } from "@workspace/ui/composed/pro-table/column-toggle";
import { ListRestart, RefreshCcw } from "lucide-react";
import type { ReactNode } from "react";
import type { ProTableVariant } from "./view-preferences";

interface DataToolbarProps<TData> {
  table: Table<TData>;
  params?: IParams[];
  filters?: Record<string, unknown>;
  title?: ReactNode;
  showTitle?: boolean;
  toolbar?: ReactNode | ReactNode[];
  loading?: boolean;
  refreshSucceeded?: boolean;
  mobileCards?: boolean;
  mobileFilterMode?: "inline" | "drawer";
  filterResetKey?: number;
  variant?: ProTableVariant;
  onRefresh: () => void;
  onReset: () => void;
  viewSettings?: ReactNode;
  labels?: Partial<{
    refresh: string;
    refreshed: string;
    refreshing: string;
    reset: string;
    columns: string;
  }>;
}

export function DataToolbar<TData>({
  table,
  params,
  filters,
  title,
  showTitle,
  toolbar,
  loading,
  refreshSucceeded,
  mobileCards,
  mobileFilterMode,
  filterResetKey,
  variant = "default",
  onRefresh,
  onReset,
  labels,
  viewSettings,
}: DataToolbarProps<TData>) {
  const isLinear = variant === "linear";

  return (
    <div
      className={
        isLinear
          ? "rounded-none border-0 border-border border-b bg-transparent px-0 py-0 shadow-none"
          : "rounded-xl border bg-card p-3 shadow-none"
      }
      data-slot="data-toolbar"
      data-variant={variant}
    >
      <div
        className={
          isLinear
            ? "admin-data-toolbar__layout flex flex-wrap items-center justify-between gap-2"
            : "admin-data-toolbar__layout flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between"
        }
      >
        <div
          className={
            isLinear
              ? "admin-data-toolbar__filters flex min-w-0 flex-1 flex-wrap items-center gap-2"
              : "admin-data-toolbar__filters flex min-w-0 flex-1 flex-col gap-3"
          }
        >
          {title ? (
            <div
              className={
                isLinear && !showTitle ? "sr-only" : "px-1 font-medium text-sm"
              }
            >
              {title}
            </div>
          ) : null}
          {params?.length ? (
            <ColumnFilter
              filters={filters}
              mobileMode={mobileFilterMode}
              params={params}
              resetKey={filterResetKey}
              table={table}
              variant={variant}
            />
          ) : null}
        </div>

        <div
          className={
            isLinear
              ? "admin-data-toolbar__controls flex shrink-0 items-center gap-1.5"
              : "admin-data-toolbar__controls flex w-full shrink-0 flex-wrap items-center justify-between gap-2 xl:w-auto xl:justify-start"
          }
        >
          <div
            className={
              isLinear
                ? "flex items-center gap-0.5"
                : "flex items-center rounded-lg border bg-background p-0.5"
            }
          >
            <Button
              aria-label={labels?.refresh || "Refresh data"}
              className={isLinear ? "size-7 rounded-[5px]" : "size-8"}
              loading={loading}
              loadingLabel={labels?.refreshing || "Refreshing data"}
              onClick={onRefresh}
              size="icon"
              success={refreshSucceeded}
              successLabel={labels?.refreshed || "Data refreshed"}
              title={labels?.refresh || "Refresh data"}
              variant="ghost"
            >
              <RefreshCcw className={loading ? "animate-spin" : undefined} />
            </Button>
            <div
              className={
                mobileCards ? "admin-table-columns hidden lg:block" : undefined
              }
            >
              <ColumnToggle
                table={table}
                title={labels?.columns}
                variant={variant}
              />
            </div>
            <Button
              aria-label={labels?.reset || "Reset table"}
              className={isLinear ? "size-7 rounded-[5px]" : "size-8"}
              onClick={onReset}
              size="icon"
              title={labels?.reset || "Reset table"}
              variant="ghost"
            >
              <ListRestart />
            </Button>
            {viewSettings}
          </div>
          {toolbar ? (
            <div className="admin-data-toolbar__actions flex min-w-0 flex-wrap items-center justify-end gap-2">
              {toolbar}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
