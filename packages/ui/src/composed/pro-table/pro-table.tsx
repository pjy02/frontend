"use client";

import { replaceEqualDeep } from "@tanstack/react-query";
import {
  type ColumnDef,
  type ColumnFiltersState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type Row,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from "@tanstack/react-table";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible";
import { useMotionProfile } from "@workspace/ui/components/motion-profile";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import Empty from "@workspace/ui/composed/empty";
import type { IParams } from "@workspace/ui/composed/pro-table/column-filter";
import { ColumnHeader } from "@workspace/ui/composed/pro-table/column-header";
import { DataToolbar } from "@workspace/ui/composed/pro-table/data-toolbar";
import { Pagination } from "@workspace/ui/composed/pro-table/pagination";
import { SortableMobileCard } from "@workspace/ui/composed/pro-table/sortable-mobile-card";
import { SortableRow } from "@workspace/ui/composed/pro-table/sortable-row";
import { ProTableWrapper } from "@workspace/ui/composed/pro-table/wrapper";
import { useReducedMotion } from "@workspace/ui/hooks/use-reduced-motion";
import { useStoredPreference } from "@workspace/ui/hooks/use-stored-preference";
import type { ResolvedMotionProfile } from "@workspace/ui/lib/motion-profile";
import { cn } from "@workspace/ui/lib/utils";
import {
  ChevronDown,
  GripVertical,
  MoreHorizontal,
  ShieldX,
  TriangleAlert,
  X,
} from "lucide-react";
import { AnimatePresence, animate, motion, useIsPresent } from "motion/react";
import type React from "react";
import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  getPageDirection,
  getRowFeedback,
  getRowIdentity,
  type PageDirection,
  type RowFeedback,
  resolveTableOperation,
  rowExit,
  type TableRefreshOptions,
} from "./data-continuity.js";

export type { TableRefreshOptions } from "./data-continuity.js";

import {
  RowActionOutlet,
  useRowActionWorkspaces,
} from "./row-action-workspaces";
import {
  type ProTableVariant,
  parseTablePreferences,
  type SavedTableView,
  safeViewFilters,
  tablePreferenceStorageKey,
  usePreferenceScope,
} from "./view-preferences";
import { TableViewSettings } from "./view-settings";

export interface ProTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  request: (
    pagination: {
      page: number;
      size: number;
    },
    filter: TValue,
    context: { signal: AbortSignal; refresh: boolean }
  ) => Promise<{ list: TData[]; total: number }>;
  params?: IParams[];
  header?: {
    title?: React.ReactNode;
    showTitle?: boolean;
    toolbar?: React.ReactNode | React.ReactNode[];
    hidden?: boolean;
  };
  actions?: {
    render?: (row: TData) => React.ReactNode[];
    batchRender?: (rows: TData[]) => React.ReactNode[];
    visibleCount?: number;
  };
  mobile?:
    | {
        detailsLimit?: number;
        render?: (row: TData) => React.ReactNode;
        getAriaLabel?: (row: TData) => string;
      }
    | false;
  mobileFilterMode?: "inline" | "drawer";
  /** Admin only. Sortable lists stay single-column to preserve vertical ordering. */
  tablet?: "list" | "grid";
  pagination?: boolean;
  action?: React.Ref<ProTableActions | undefined>;
  texts?: Partial<{
    actions: string;
    asc: string;
    desc: string;
    hide: string;
    textRowsPerPage: string;
    textPageOf: (current: number, total: number) => string;
    selectedRowsText: (total: number) => string;
    refresh: string;
    reset: string;
    columns: string;
    fetchError: string;
    permissionDenied: string;
    retry: string;
    moreActions: string;
  }>;
  empty?: React.ReactNode;
  onSort?: (
    sourceId: string | number,
    targetId: string | number | null,
    items: TData[]
  ) => Promise<TData[]>;
  sortOnlyUnfiltered?: boolean;
  onFiltersChange?: (filters: Record<string, unknown>) => void;
  initialFilters?: Record<string, unknown>;
  onPaginationChange?: (pagination: ProTablePagination) => void;
  initialPagination?: Partial<ProTablePagination>;
  validateFilters?: (filters: TValue) => string | undefined;
  resetFilters?: Record<string, unknown>;
  onDataReady?: () => void;
  preferencesKey?: string;
  variant?: ProTableVariant;
}

export interface ProTablePagination {
  page: number;
  size: number;
}

export interface ProTableActions {
  refresh: (options?: TableRefreshOptions) => Promise<void>;
  reset: () => void;
}

export function ProTable<
  TData extends Record<string, unknown> & { id?: string | number },
  TValue extends Record<string, unknown>,
>({
  columns,
  request,
  params,
  header,
  actions,
  action,
  texts,
  empty,
  onSort: sortRows,
  sortOnlyUnfiltered,
  onFiltersChange,
  initialFilters,
  onPaginationChange,
  initialPagination,
  validateFilters,
  resetFilters,
  onDataReady,
  mobile,
  mobileFilterMode,
  tablet = "list",
  preferencesKey,
  pagination: paginationEnabled = true,
  variant,
}: ProTableProps<TData, TValue>) {
  const { t } = useTranslation("components");
  const rootRef = useRef<HTMLDivElement>(null);
  const motionProfile = useMotionProfile();
  const preferenceScope = usePreferenceScope();
  const effectiveVariant: ProTableVariant =
    variant ?? preferenceScope?.variant ?? "default";
  const isLinear = effectiveVariant === "linear";
  // The Admin tablet stylesheet intentionally keeps cards/lists through 1279px.
  // Follow that policy, not Tailwind's generic lg breakpoint, or neither view
  // would be visible at 1024px after removing the hidden duplicate tree.
  const compactQuery = preferenceScope
    ? "(max-width: 1279px)"
    : "(max-width: 1023px)";
  const [compact, setCompact] = useState(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(compactQuery).matches
  );
  useEffect(() => {
    if (!motionProfile || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(compactQuery);
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [Boolean(motionProfile), compactQuery]);
  const workspaceHostRef = useRef<(id: string) => HTMLDivElement | null>(
    () => null
  );
  const actionOptions = useRef({
    actions,
    texts,
    t,
    memoize: Boolean(motionProfile),
  });
  actionOptions.current = {
    actions,
    texts,
    t,
    memoize: Boolean(motionProfile),
  };
  // A new component type on each table render unmounts open row workspaces.
  // Keep the renderer identity stable while reading the latest callbacks/text.
  const renderActions = useCallback(({ row }: { row: Row<TData> }) => {
    const {
      actions: currentActions,
      texts: currentTexts,
      t: translate,
      memoize,
    } = actionOptions.current;
    const Actions = memoize ? MemoizedDataRowActions : DataRowActions;
    if (memoize)
      return <RowActionOutlet host={workspaceHostRef.current(row.id)} />;
    return (
      <Actions
        data={row.original}
        moreLabel={
          currentTexts?.moreActions ||
          translate("table.moreActions", "More actions")
        }
        render={currentActions?.render}
        visibleCount={currentActions?.visibleCount}
      />
    );
  }, []);
  const columnSignature = columns
    .map(
      (column, index) =>
        column.id ||
        ("accessorKey" in column
          ? String(column.accessorKey)
          : `column-${index}`)
    )
    .join("|");
  const preferenceKey = preferenceScope?.accountKey
    ? tablePreferenceStorageKey(
        preferenceScope.accountKey,
        preferenceScope.pageKey,
        preferencesKey || columnSignature
      )
    : null;
  const [viewPreferences, setViewPreferences, storageUnavailable] =
    useStoredPreference(preferenceKey, parseTablePreferences);
  const columnVisibility = viewPreferences.visibility;
  const setColumnVisibility = (
    update: VisibilityState | ((current: VisibilityState) => VisibilityState)
  ) =>
    setViewPreferences((current) => ({
      ...current,
      visibility:
        typeof update === "function" ? update(current.visibility) : update,
    }));
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(() =>
    toColumnFilters(initialFilters || {})
  );
  const onSort =
    sortOnlyUnfiltered && columnFilters.length ? undefined : sortRows;
  const [rowSelection, setRowSelection] = useState({});
  const [filterResetKey, setFilterResetKey] = useState(0);
  const [data, setData] = useState<TData[]>([]);
  const [rowCount, setRowCount] = useState<number>(0);
  const normalizedInitialPagination = normalizePagination(initialPagination);
  const initialPageIndex = normalizedInitialPagination.pageIndex;
  const initialPageSize = normalizedInitialPagination.pageSize;
  const [pagination, setPagination] = useState(normalizedInitialPagination);
  const requestIdRef = useRef(0);
  const requestAbortRef = useRef<AbortController | null>(null);
  const onFiltersChangeRef = useRef(onFiltersChange);
  const onPaginationChangeRef = useRef(onPaginationChange);
  const initialFiltersRef = useRef(initialFilters);
  const initialFiltersSnapshot = serializeColumnFilters(
    toColumnFilters(initialFilters || {})
  );
  const previousInitialFiltersRef = useRef(initialFiltersSnapshot);
  const initialPaginationSnapshot = serializePagination(
    normalizedInitialPagination
  );
  const previousInitialPaginationRef = useRef(initialPaginationSnapshot);
  onFiltersChangeRef.current = onFiltersChange;
  onPaginationChangeRef.current = onPaginationChange;
  initialFiltersRef.current = initialFilters;
  const [isLoading, setIsLoading] = useState(false);
  const [filterError, setFilterError] = useState<string>();
  const onDataReadyRef = useRef(onDataReady);
  onDataReadyRef.current = onDataReady;
  const dataRef = useRef<TData[]>([]);
  const lastLoadedPageRef = useRef(normalizedInitialPagination.pageIndex);
  const lastLoadedQueryRef = useRef<string | undefined>(undefined);
  const [operation, setOperation] = useState<TableRefreshOptions>({
    reason: "initial",
  });
  const mobileResultRef = useRef<HTMLDivElement>(null);
  const desktopResultRef = useRef<HTMLTableSectionElement>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pageDirection, setPageDirection] = useState<PageDirection>("none");
  const [pageTransitionVersion, setPageTransitionVersion] = useState(0);
  const [refreshSucceeded, setRefreshSucceeded] = useState(false);
  const [rowFeedback, setRowFeedback] = useState<Record<string, RowFeedback>>(
    {}
  );
  const reducedMotion = useReducedMotion();
  const presets = motionProfile?.presets;
  const MobileRowActions = motionProfile
    ? MemoizedDataRowActions
    : DataRowActions;
  const adminMotionEnabled =
    typeof document !== "undefined" &&
    document.documentElement.classList.contains("admin-console") &&
    !reducedMotion;
  const mobileCardsEnabled = mobile !== false;
  const [fetchError, setFetchError] = useState<"error" | "forbidden" | null>(
    null
  );
  const sortLock = useRef(false);
  const [sortPending, setSortPending] = useState(false);
  const [sortFailed, setSortFailed] = useState(false);
  const guardedSort: typeof onSort =
    onSort &&
    (async (source, target, items) => {
      if (!motionProfile) return onSort(source, target, items);
      if (sortLock.current) return dataRef.current;
      sortLock.current = true;
      setSortPending(true);
      setSortFailed(false);
      const revision = requestIdRef.current;
      const snapshot = items.map((item) => ({ ...item }));
      try {
        const updated = await onSort(source, target, snapshot);
        return revision === requestIdRef.current ? updated : dataRef.current;
      } catch {
        setSortFailed(true);
        return dataRef.current;
      } finally {
        sortLock.current = false;
        setSortPending(false);
      }
    });
  const setContinuousData: React.Dispatch<React.SetStateAction<TData[]>> = (
    nextValue
  ) => {
    setOperation({ reason: "sort" });
    setRowFeedback({});
    setData((currentData) => {
      const nextData =
        typeof nextValue === "function" ? nextValue(currentData) : nextValue;
      dataRef.current = nextData;
      return nextData;
    });
  };

  const tableColumns = useMemo(
    () =>
      [
        ...(onSort
          ? [
              {
                id: "sortable",
                header: (
                  <GripVertical className="h-4 w-4 cursor-move text-muted-foreground hover:text-foreground" />
                ),
                enableSorting: false,
                enableHiding: false,
              },
            ]
          : []),
        ...(actions?.batchRender
          ? [
              createSelectColumn<TData, TValue>({
                selectAll: t("table.selectAll", "Select all rows on this page"),
                selectRow: t("table.selectRow", "Select row"),
              }),
            ]
          : []),
        ...columns.map(
          (column) =>
            ({
              enableSorting: false,
              ...column,
            }) as ColumnDef<TData, TValue>
        ),
        ...(actions?.render
          ? ([
              {
                id: "actions",
                header: texts?.actions,
                cell: renderActions,
                enableSorting: false,
                enableHiding: false,
              },
            ] as ColumnDef<TData, TValue>[])
          : []),
      ] as ColumnDef<TData, TValue>[],
    [
      Boolean(onSort),
      Boolean(actions?.batchRender),
      Boolean(actions?.render),
      columns,
      texts?.actions,
      renderActions,
      t,
    ]
  );
  const table = useReactTable({
    data,
    columns: tableColumns,
    onPaginationChange: setPagination,
    onSortingChange: (updater) => {
      setSorting(updater);
      setOperation({ reason: "sort" });
      setRowFeedback({});
    },
    onColumnFiltersChange: (updater) => {
      setColumnFilters((current) =>
        typeof updater === "function" ? updater(current) : updater
      );
      setPagination((current) =>
        current.pageIndex === 0 ? current : { ...current, pageIndex: 0 }
      );
    },
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getRowId: (row, index) => getRowIdentity(row, index),
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      pagination,
    },
    manualPagination: true,
    manualFiltering: true,
    rowCount,
    manualSorting: true,
  });
  const getWorkspaceHost = useRowActionWorkspaces(
    table.getRowModel().rows.map((row) => row.id),
    Boolean(motionProfile && actions?.render)
  );
  workspaceHostRef.current = getWorkspaceHost;

  const fetchData = async (
    showRefreshFeedback = false,
    options: TableRefreshOptions = {}
  ) => {
    const requestId = ++requestIdRef.current;
    requestAbortRef.current?.abort();
    const controller = new AbortController();
    requestAbortRef.current = controller;
    const filters = Object.fromEntries(
      columnFilters.map((item) => [item.id, item.value])
    ) as TValue;
    const validationError = validateFilters?.(filters);
    setFilterError(validationError);
    if (validationError) {
      setIsLoading(false);
      setFetchError(null);
      if (options.throwOnError) throw new Error(validationError);
      return;
    }
    setIsLoading(true);
    setFetchError(null);
    if (showRefreshFeedback) setRefreshSucceeded(false);
    try {
      const response = await request(
        {
          page: pagination.pageIndex + 1,
          size: pagination.pageSize,
        },
        filters,
        { signal: controller.signal, refresh: showRefreshFeedback }
      );
      if (requestId !== requestIdRef.current && options.throwOnError) {
        throw new Error("Table synchronization was superseded");
      }
      if (requestId === requestIdRef.current) {
        const lastPage = Math.max(
          0,
          Math.ceil(response.total / pagination.pageSize) - 1
        );
        if (paginationEnabled && pagination.pageIndex > lastPage) {
          setRowCount(response.total);
          setPagination((current) => ({ ...current, pageIndex: lastPage }));
          setRowSelection({});
          return;
        }
        const previousData = dataRef.current;
        const query = `${serializeColumnFilters(columnFilters)}\n${serializePagination(pagination)}`;
        const reason = resolveTableOperation(
          lastLoadedQueryRef.current,
          query,
          options
        );
        const nextOperation = { ...options, reason };
        const nextFeedback = getRowFeedback(
          previousData,
          response.list,
          nextOperation
        );
        setOperation(nextOperation);
        lastLoadedQueryRef.current = query;
        const nextPageDirection = getPageDirection(
          lastLoadedPageRef.current,
          pagination.pageIndex
        );

        // Admin opt-in only. Preserve unchanged JSON row identities without
        // caching requests or skipping fresh server responses.
        const nextData = motionProfile
          ? replaceEqualDeep(previousData, response.list)
          : response.list;
        dataRef.current = nextData;
        setData(nextData);
        setRowCount(response.total);
        setRowFeedback((current) =>
          Object.keys(current).length === 0 &&
          Object.keys(nextFeedback).length === 0
            ? current
            : nextFeedback
        );
        setPageDirection(nextPageDirection);
        if (reason === "pagination" || reason === "filter") {
          setPageTransitionVersion((version) => version + 1);
        }
        lastLoadedPageRef.current = pagination.pageIndex;

        if (feedbackTimerRef.current) {
          clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = null;
        }
        const mutation = ["create", "edit", "delete"].includes(reason);
        if (mutation || Object.keys(nextFeedback).length > 0) {
          feedbackTimerRef.current = setTimeout(() => {
            setRowFeedback((current) =>
              Object.keys(current).length ? {} : current
            );
            if (mutation) {
              setOperation((current) =>
                current === nextOperation ? { reason: "refresh" } : current
              );
            }
          }, presets?.feedback.durationMs ?? 900);
        }

        if (showRefreshFeedback) {
          setRefreshSucceeded(true);
          if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
          refreshTimerRef.current = setTimeout(
            () => setRefreshSucceeded(false),
            presets?.feedback.durationMs ?? 900
          );
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        if (options.throwOnError) throw error;
        return;
      }
      console.error("Fetch data error:", error);
      if (requestId === requestIdRef.current) {
        const candidate = error as {
          code?: number;
          status?: number;
          response?: {
            status?: number;
            data?: { code?: number; data?: { code?: number } };
          };
        };
        const code =
          candidate?.response?.data?.data?.code ??
          candidate?.response?.data?.code ??
          candidate?.response?.status ??
          candidate?.status ??
          candidate?.code;
        if (dataRef.current.length === 0) {
          setData([]);
          setRowCount(0);
        }
        setFetchError(code === 403 || code === 40_005 ? "forbidden" : "error");
      }
      if (options.throwOnError) throw error;
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  };
  const reset = async () => {
    setFilterResetKey((value) => value + 1);
    setSorting([]);
    setColumnFilters(toColumnFilters(resetFilters || {}));
    if (!preferenceKey) setColumnVisibility({});
    setRowSelection({});
    setPagination((current) => ({ ...current, pageIndex: 0, pageSize: 10 }));
    table.resetGlobalFilter(true);
  };
  const resetFiltersOnly = () => {
    setFilterResetKey((value) => value + 1);
    setColumnFilters(toColumnFilters(resetFilters || {}));
    setRowSelection({});
    setPagination((current) => ({ ...current, pageIndex: 0 }));
    table.resetGlobalFilter(true);
  };
  const restoreDefaults = () => {
    reset();
    setViewPreferences((current) => ({
      ...current,
      visibility: {},
      density: "comfortable",
    }));
  };
  const editableFilterKeys = new Set((params || []).map((param) => param.key));
  const currentFilters = Object.fromEntries(
    columnFilters.map((item) => [item.id, item.value])
  );
  const sensitiveViewFilters = Object.keys(currentFilters).some(
    (key) =>
      editableFilterKeys.has(key) &&
      !Object.hasOwn(safeViewFilters(currentFilters), key)
  );
  const saveView = (name: string) => {
    const filters = safeViewFilters(
      Object.fromEntries(
        Object.entries(currentFilters).filter(([key]) =>
          editableFilterKeys.has(key)
        )
      )
    );
    setViewPreferences((current) => {
      const existing = current.views.find((view) => view.name === name);
      if (!existing && current.views.length >= 10) return current;
      const view: SavedTableView = {
        id: existing?.id || crypto.randomUUID(),
        name,
        filters,
        visibility: current.visibility,
        density: current.density,
      };
      return {
        ...current,
        views: [...current.views.filter((item) => item.id !== view.id), view],
      };
    });
  };
  const applyView = (view: SavedTableView) => {
    setFilterResetKey((value) => value + 1);
    const filters = {
      ...Object.fromEntries(
        Object.entries(initialFilters || {}).filter(
          ([key]) => !editableFilterKeys.has(key)
        )
      ),
      ...Object.fromEntries(
        Object.entries(view.filters).filter(([key]) =>
          editableFilterKeys.has(key)
        )
      ),
    } as TValue;
    const error = validateFilters?.(filters);
    if (error) {
      setFilterError(error);
      return;
    }
    const hidableIds = new Set(
      table
        .getAllLeafColumns()
        .filter((column) => column.getCanHide())
        .map((column) => column.id)
    );
    setViewPreferences((current) => ({
      ...current,
      density: view.density,
      visibility: Object.fromEntries(
        Object.entries(view.visibility).filter(([id]) => hidableIds.has(id))
      ),
    }));
    setColumnFilters(toColumnFilters(filters));
    setRowSelection({});
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  useLayoutEffect(() => {
    if (!isLoading && data.length > 0) onDataReadyRef.current?.();
  }, [data, isLoading]);
  useImperativeHandle(action, () => ({
    refresh: (options) => fetchData(false, options),
    reset,
  }));

  useEffect(
    () => () => {
      requestIdRef.current += 1;
      requestAbortRef.current?.abort();
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    },
    []
  );

  // One interruptible result-region transition. Never key/remount the rows:
  // filters/page changes are navigation, not additions/deletions.
  useEffect(() => {
    if (!adminMotionEnabled || pageTransitionVersion === 0) return;
    const elements = [mobileResultRef.current, desktopResultRef.current].filter(
      (element): element is HTMLDivElement | HTMLTableSectionElement =>
        element !== null
    );
    let active = true;
    const controls = elements.map((element) => {
      const control = animate(
        element,
        { opacity: [0.72, 1] },
        presets?.pagination.transition ?? { duration: 0.16 }
      );
      control.then(() => {
        if (active) element.style.opacity = "";
      });
      return control;
    });
    return () => {
      active = false;
      for (const control of controls) control.stop();
      for (const element of elements) element.style.opacity = "";
    };
  }, [pageTransitionVersion, adminMotionEnabled, presets?.pagination]);

  const filtersSnapshot = serializeColumnFilters(columnFilters);
  const paginationSnapshot = serializePagination(pagination);
  // A popstate can deliver URL props before table state is restored. Never
  // request or write the old filters/pagination back into that history entry.
  const restoringExternalState =
    (previousInitialFiltersRef.current !== initialFiltersSnapshot ||
      previousInitialPaginationRef.current !== initialPaginationSnapshot) &&
    (filtersSnapshot !== initialFiltersSnapshot ||
      paginationSnapshot !== initialPaginationSnapshot);

  const visibleRowCount = table.getRowModel().rows.length;
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const keyboardScopeKey = `${pagination.pageIndex}:${pagination.pageSize}:${filtersSnapshot}:${data.length}`;

  useEffect(() => {
    if (keyboardScopeKey) {
      setActiveRowIndex(null);
    }
  }, [keyboardScopeKey]);

  useEffect(() => {
    if (!isLinear || (motionProfile && compact && mobileCardsEnabled)) return;
    if (typeof window === "undefined") return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      if (
        document.querySelector(
          '[role="dialog"][data-state="open"], [role="menu"], [data-slot="popover-content"]'
        )
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="textbox"]'
        )
      ) {
        return;
      }
      if (visibleRowCount === 0) return;

      const focusInsideTable = Boolean(
        target && rootRef.current?.contains(target)
      );
      const focusNeutral =
        target === document.body || target === document.documentElement;
      const isArrowNav = event.key === "ArrowDown" || event.key === "ArrowUp";
      const isVimNav = event.key === "j" || event.key === "k";

      if (isVimNav || (isArrowNav && (focusInsideTable || focusNeutral))) {
        event.preventDefault();
        const delta = event.key === "j" || event.key === "ArrowDown" ? 1 : -1;
        setActiveRowIndex((current) => {
          const next =
            current === null
              ? delta > 0
                ? 0
                : visibleRowCount - 1
              : Math.max(0, Math.min(visibleRowCount - 1, current + delta));
          rootRef.current
            ?.querySelector<HTMLElement>(`tr[data-row-index="${next}"]`)
            ?.scrollIntoView({ block: "nearest" });
          return next;
        });
        return;
      }

      if (event.key === "Escape" && activeRowIndex !== null) {
        setActiveRowIndex(null);
        return;
      }

      if (
        event.key === "Enter" &&
        activeRowIndex !== null &&
        !target?.closest("button, a, [role='button'], [role='checkbox']")
      ) {
        const activeRow = rootRef.current?.querySelector<HTMLElement>(
          `tr[data-row-index="${activeRowIndex}"]`
        );
        const primaryAction =
          activeRow?.querySelector<HTMLElement>(
            ".admin-row-actions :is(a[href], button:not([disabled]))"
          ) ?? activeRow?.querySelector<HTMLElement>("a[href]");
        if (primaryAction) {
          event.preventDefault();
          primaryAction.click();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isLinear,
    motionProfile,
    compact,
    mobileCardsEnabled,
    visibleRowCount,
    activeRowIndex,
  ]);

  useEffect(() => {
    if (restoringExternalState) {
      requestIdRef.current += 1;
      setFilterResetKey((value) => value + 1);
    }
    if (previousInitialFiltersRef.current === initialFiltersSnapshot) {
      return;
    }
    previousInitialFiltersRef.current = initialFiltersSnapshot;
    const nextFilters = toColumnFilters(initialFiltersRef.current || {});
    setColumnFilters((current) =>
      serializeColumnFilters(current) === initialFiltersSnapshot
        ? current
        : nextFilters
    );
    setPagination((current) =>
      serializePagination(current) === initialPaginationSnapshot
        ? current
        : { pageIndex: initialPageIndex, pageSize: initialPageSize }
    );
  }, [
    initialFiltersSnapshot,
    initialPaginationSnapshot,
    initialPageIndex,
    initialPageSize,
  ]);

  useEffect(() => {
    if (previousInitialPaginationRef.current === initialPaginationSnapshot) {
      return;
    }
    previousInitialPaginationRef.current = initialPaginationSnapshot;
    setPagination((current) =>
      serializePagination(current) === initialPaginationSnapshot
        ? current
        : { pageIndex: initialPageIndex, pageSize: initialPageSize }
    );
  }, [initialPaginationSnapshot, initialPageIndex, initialPageSize]);

  useEffect(() => {
    if (restoringExternalState) return;
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagination.pageIndex, pagination.pageSize, filtersSnapshot]);

  useEffect(() => {
    if (restoringExternalState) return;
    onFiltersChangeRef.current?.(
      Object.fromEntries(
        columnFilters.map((filter) => [filter.id, filter.value])
      )
    );
    // The serialized value changes only when the committed filters change;
    // callback identity changes must not cause router update loops.
  }, [filtersSnapshot]);

  useEffect(() => {
    if (restoringExternalState) return;
    onPaginationChangeRef.current?.({
      page: pagination.pageIndex + 1,
      size: pagination.pageSize,
    });
  }, [paginationSnapshot, pagination.pageIndex, pagination.pageSize]);

  const selectedRows = table
    .getSelectedRowModel()
    .flatRows.map((row) => row.original);
  const selectedCount = selectedRows.length;

  return (
    <div
      aria-busy={isLoading}
      className={cn(
        "admin-pro-table flex min-w-0 flex-col",
        isLinear ? "gap-0" : "gap-4"
      )}
      data-density={preferenceKey ? viewPreferences.density : undefined}
      data-loading={isLoading}
      data-operation={operation.reason}
      data-refreshing={isLoading && data.length > 0}
      data-selection-active={selectedCount > 0 && Boolean(actions?.batchRender)}
      data-sort-pending={sortPending || undefined}
      data-tablet-layout={
        preferenceScope && mobileCardsEnabled
          ? onSort
            ? "list"
            : tablet
          : undefined
      }
      data-variant={effectiveVariant}
      ref={rootRef}
    >
      {sortFailed && (
        <p className="text-destructive text-sm" role="alert">
          {t(
            "table.sortFailed",
            "The order was not confirmed. The original order is retained; retry when safe."
          )}
        </p>
      )}
      {!header?.hidden && (
        <DataToolbar
          filterResetKey={filterResetKey}
          filters={Object.fromEntries(
            columnFilters.map((item) => [item.id, item.value])
          )}
          labels={{
            columns: texts?.columns || t("table.columns", "Choose columns"),
            refresh: texts?.refresh || t("table.refresh", "Refresh data"),
            refreshed: t("table.refreshed", "Data refreshed"),
            refreshing: t("table.refreshing", "Refreshing data"),
            reset: preferenceKey
              ? t("table.views.resetFilters", "Reset filters")
              : texts?.reset || t("table.reset", "Reset table"),
          }}
          loading={isLoading}
          mobileCards={mobileCardsEnabled}
          mobileFilterMode={mobileFilterMode}
          onRefresh={() => fetchData(true)}
          onReset={preferenceKey ? resetFiltersOnly : reset}
          params={params}
          refreshSucceeded={refreshSucceeded}
          showTitle={header?.showTitle}
          table={table}
          title={header?.title}
          toolbar={header?.toolbar}
          variant={effectiveVariant}
          viewSettings={
            preferenceKey ? (
              <TableViewSettings
                invalidFilters={Boolean(
                  validateFilters?.(currentFilters as TValue)
                )}
                key={preferenceKey}
                onApply={applyView}
                onDelete={(id) =>
                  setViewPreferences((current) => ({
                    ...current,
                    views: current.views.filter((view) => view.id !== id),
                  }))
                }
                onDensity={(density) =>
                  setViewPreferences((current) => ({ ...current, density }))
                }
                onRestore={restoreDefaults}
                onSave={saveView}
                preferences={viewPreferences}
                sensitiveFilters={sensitiveViewFilters}
                unavailable={storageUnavailable}
              />
            ) : undefined
          }
        />
      )}

      {filterError && (
        <div
          className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-destructive text-sm"
          role="alert"
        >
          {filterError}
        </div>
      )}

      {fetchError && data.length > 0 ? (
        <div
          className="admin-pro-table-stale-alert flex items-center justify-between gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm"
          role="alert"
        >
          <span className="min-w-0 text-destructive">
            {texts?.fetchError ||
              t(
                "table.staleData",
                "Refresh failed. Showing the previously loaded data."
              )}
          </span>
          <Button
            loading={isLoading}
            loadingLabel={t("table.refreshing", "Refreshing data")}
            onClick={() => fetchData(true)}
            size="sm"
            variant="outline"
          >
            {texts?.retry || t("table.retry", "Try again")}
          </Button>
        </div>
      ) : null}

      {actions?.batchRender &&
        typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence initial={false}>
            {selectedCount > 0 ? (
              <BatchActionBar
                animate={{ opacity: 1, y: 0 }}
                className="pointer-events-none fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex justify-center sm:inset-x-6 sm:bottom-[calc(1rem+env(safe-area-inset-bottom))]"
                exit={
                  adminMotionEnabled
                    ? { opacity: 0, y: presets?.batch.distance ?? 8 }
                    : undefined
                }
                initial={
                  adminMotionEnabled
                    ? { opacity: 0, y: presets?.batch.distance ?? 8 }
                    : false
                }
                key="batch-actions"
                transition={
                  adminMotionEnabled
                    ? (presets?.batch.transition ?? { duration: 0.18 })
                    : { duration: 0 }
                }
              >
                <div
                  aria-label={t("table.batchActions", "Batch actions")}
                  className="admin-batch-actions pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border bg-popover/95 p-2 pl-3 text-popover-foreground shadow-xl backdrop-blur-md sm:justify-start"
                  role="toolbar"
                >
                  <span
                    aria-live="polite"
                    className="shrink-0 font-medium text-sm"
                  >
                    {texts?.selectedRowsText?.(selectedCount) ||
                      t("table.selectedRows", "Selected {{count}} rows", {
                        count: selectedCount,
                      })}
                  </span>
                  <div className="flex min-w-0 flex-wrap items-center justify-center gap-2 sm:justify-end">
                    {actions.batchRender(selectedRows)}
                  </div>
                  <Button
                    aria-label={t("table.clearSelection", "Clear selection")}
                    className="ml-0 rounded-full sm:ml-1"
                    onClick={() => {
                      const checkbox =
                        rootRef.current?.querySelector<HTMLElement>(
                          '[role="checkbox"][data-state="checked"]'
                        );
                      table.resetRowSelection();
                      checkbox?.focus({ preventScroll: true });
                    }}
                    size="icon-sm"
                    title={t("table.clearSelection", "Clear selection")}
                    variant="ghost"
                  >
                    <X />
                  </Button>
                </div>
              </BatchActionBar>
            ) : null}
          </AnimatePresence>,
          document.body
        )}

      {mobileCardsEnabled && (!motionProfile || compact) ? (
        <ProTableWrapper
          data={data}
          onSort={guardedSort}
          setData={setContinuousData}
        >
          <div
            className="admin-pro-table-mobile grid items-start gap-3 lg:hidden"
            data-page-direction={pageDirection}
            ref={mobileResultRef}
          >
            <AnimatePresence
              custom={operation}
              initial={false}
              mode="popLayout"
            >
              {table.getRowModel().rows.map((row) => {
                const label = mobile?.getAriaLabel
                  ? mobile.getAriaLabel(row.original)
                  : t("table.recordLabel", "Record {{number}}", {
                      number: row.index + 1,
                    });
                const body = mobile?.render ? (
                  mobile.render(row.original)
                ) : (
                  <DefaultMobileCard
                    detailsLimit={mobile?.detailsLimit}
                    row={row}
                  />
                );
                const selection = actions?.batchRender ? (
                  <Checkbox
                    aria-label={t("table.selectRow", "Select row")}
                    checked={row.getIsSelected()}
                    className="admin-pro-table-selection"
                    onCheckedChange={(value) => row.toggleSelected(!!value)}
                  />
                ) : null;
                const rowActionsMenu = motionProfile ? (
                  <RowActionOutlet host={getWorkspaceHost(row.id)} />
                ) : (
                  <MobileRowActions
                    data={row.original}
                    moreLabel={
                      texts?.moreActions ||
                      t("table.moreActions", "More actions")
                    }
                    render={actions?.render}
                    visibleCount={actions?.visibleCount}
                  />
                );
                const feedback = rowFeedback[row.id];

                if (onSort) {
                  return (
                    <SortableMobileCard
                      disabled={sortPending}
                      dragLabel={t("table.reorderRow", "Reorder")}
                      feedback={feedback}
                      footerEnd={rowActionsMenu}
                      footerStart={selection}
                      id={row.id}
                      key={row.id}
                      label={label}
                      motionEnabled={adminMotionEnabled}
                      mutationLayout={
                        adminMotionEnabled &&
                        ["create", "delete"].includes(operation.reason || "")
                      }
                      selected={row.getIsSelected()}
                    >
                      {body}
                    </SortableMobileCard>
                  );
                }

                return (
                  <motion.article
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    aria-label={label}
                    className="admin-pro-table-card overflow-hidden rounded-xl border bg-card"
                    data-feedback={feedback}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    exit="removed"
                    initial={
                      adminMotionEnabled && feedback === "added"
                        ? {
                            opacity: 0,
                            scale: presets?.dataEnter.scale ?? 0.99,
                            y: presets?.dataEnter.distance ?? 4,
                          }
                        : false
                    }
                    key={row.id}
                    layout={
                      adminMotionEnabled &&
                      ["create", "delete"].includes(operation.reason || "")
                        ? "position"
                        : false
                    }
                    transition={getRowMotionTransition(
                      adminMotionEnabled,
                      presets
                    )}
                    variants={{
                      removed: rowExit(
                        row.id,
                        adminMotionEnabled,
                        presets?.dataExit.transition.duration
                      ),
                    }}
                  >
                    <div className="admin-pro-table-card__body p-4">{body}</div>
                    {(actions?.batchRender || actions?.render) && (
                      <div className="admin-pro-table-card__footer flex min-h-12 items-center justify-between gap-3 border-t bg-muted/20 px-3 py-2">
                        {selection || <span />}
                        {rowActionsMenu}
                      </div>
                    )}
                  </motion.article>
                );
              })}
            </AnimatePresence>
            {table.getRowModel().rows.length ? null : isLoading ? (
              Array.from({ length: 3 }, (_, index) => (
                <div
                  className="admin-pro-table-placeholder space-y-3 rounded-xl border bg-card p-4"
                  key={`mobile-skeleton-${index}`}
                >
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-4/5" />
                </div>
              ))
            ) : fetchError ? (
              <div
                className="col-span-full flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl border bg-card p-6 text-center"
                role="alert"
              >
                <div
                  className={cn(
                    "grid size-10 place-items-center rounded-full",
                    fetchError === "forbidden"
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "bg-destructive/10 text-destructive"
                  )}
                >
                  {fetchError === "forbidden" ? (
                    <ShieldX className="size-5" />
                  ) : (
                    <TriangleAlert className="size-5" />
                  )}
                </div>
                <p className="font-medium text-sm">
                  {fetchError === "forbidden"
                    ? texts?.permissionDenied ||
                      t(
                        "table.permissionDenied",
                        "You do not have permission to view this data"
                      )
                    : texts?.fetchError ||
                      t("table.loadError", "Unable to load data")}
                </p>
                {fetchError === "error" ? (
                  <Button
                    onClick={() => fetchData(true)}
                    size="sm"
                    variant="outline"
                  >
                    {texts?.retry || t("table.retry", "Try again")}
                  </Button>
                ) : null}
              </div>
            ) : (
              <div className="col-span-full rounded-xl border bg-card py-10">
                {empty || <Empty />}
              </div>
            )}
          </div>
        </ProTableWrapper>
      ) : null}

      {!(motionProfile && compact && mobileCardsEnabled) && (
        <div
          className={cn(
            "admin-pro-table-desktop relative min-w-0 overflow-hidden",
            isLinear
              ? "rounded-none border-0 bg-transparent"
              : "rounded-xl border bg-card",
            mobileCardsEnabled && "hidden lg:block"
          )}
        >
          <div aria-hidden="true" className="admin-pro-table-progress" />
          <ProTableWrapper
            data={data}
            onSort={guardedSort}
            setData={setContinuousData}
          >
            <Table className="w-full">
              <TableHeader
                className={
                  isLinear
                    ? "bg-transparent"
                    : "bg-[color-mix(in_srgb,var(--muted)_45%,var(--card))]"
                }
              >
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <TableHead
                        className={cn(
                          "!z-auto",
                          getTableHeaderClass(header.column.id)
                        )}
                        key={header.id}
                      >
                        <ColumnHeader
                          header={header}
                          text={{
                            asc: texts?.asc,
                            desc: texts?.desc,
                            hide: texts?.hide,
                          }}
                        />
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody
                className="admin-pro-table-content"
                data-page-direction={pageDirection}
                ref={desktopResultRef}
              >
                {onSort ? (
                  <AnimatePresence
                    custom={operation}
                    initial={false}
                    mode="popLayout"
                  >
                    {table.getRowModel().rows.map((row, rowIndex) => (
                      <SortableRow
                        className={isLinear ? "h-10" : "h-13"}
                        disabled={sortPending}
                        feedback={rowFeedback[row.id]}
                        focused={isLinear && activeRowIndex === rowIndex}
                        id={row.id}
                        isSortable
                        key={row.id}
                        motionEnabled={adminMotionEnabled}
                        mutationLayout={
                          adminMotionEnabled &&
                          ["create", "delete"].includes(operation.reason || "")
                        }
                        rowIndex={rowIndex}
                        selected={row.getIsSelected()}
                      >
                        {row
                          .getVisibleCells()
                          .filter((cell) => cell.column.id !== "sortable")
                          .map((cell) => (
                            <TableCell
                              className={getTableCellClass(cell.column.id)}
                              key={cell.id}
                            >
                              {flexRender(
                                cell.column.columnDef.cell,
                                cell.getContext()
                              )}
                            </TableCell>
                          ))}
                      </SortableRow>
                    ))}
                  </AnimatePresence>
                ) : (
                  <AnimatePresence
                    custom={operation}
                    initial={false}
                    mode="popLayout"
                  >
                    {table.getRowModel().rows.map((row, rowIndex) => (
                      <AnimatedTableRow
                        className={isLinear ? "h-10" : "h-13"}
                        feedback={rowFeedback[row.id]}
                        focused={isLinear && activeRowIndex === rowIndex}
                        id={row.id}
                        key={row.id}
                        layoutEnabled={["create", "delete"].includes(
                          operation.reason || ""
                        )}
                        motionEnabled={adminMotionEnabled}
                        rowIndex={rowIndex}
                        selected={row.getIsSelected()}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <TableCell
                            className={getTableCellClass(cell.column.id)}
                            key={cell.id}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext()
                            )}
                          </TableCell>
                        ))}
                      </AnimatedTableRow>
                    ))}
                  </AnimatePresence>
                )}
                {table.getRowModel().rows.length ? null : isLoading ? (
                  Array.from(
                    { length: Math.min(pagination.pageSize, 6) },
                    (_, rowIndex) => (
                      <TableRow
                        className={isLinear ? "h-10" : "h-13"}
                        key={`skeleton-${rowIndex}`}
                      >
                        {table.getVisibleLeafColumns().map((column) => (
                          <TableCell key={column.id}>
                            <Skeleton className="h-4 w-[72%] min-w-12" />
                          </TableCell>
                        ))}
                      </TableRow>
                    )
                  )
                ) : fetchError ? (
                  <TableRow>
                    <TableCell
                      className="py-20"
                      colSpan={table.getVisibleLeafColumns().length}
                    >
                      <div
                        className="flex flex-col items-center gap-3 text-center"
                        role="alert"
                      >
                        <div
                          className={cn(
                            "grid size-10 place-items-center rounded-full",
                            fetchError === "forbidden"
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              : "bg-destructive/10 text-destructive"
                          )}
                        >
                          {fetchError === "forbidden" ? (
                            <ShieldX className="size-5" />
                          ) : (
                            <TriangleAlert className="size-5" />
                          )}
                        </div>
                        <p className="font-medium text-sm">
                          {fetchError === "forbidden"
                            ? texts?.permissionDenied ||
                              t(
                                "table.permissionDenied",
                                "You do not have permission to view this data"
                              )
                            : texts?.fetchError ||
                              t("table.loadError", "Unable to load data")}
                        </p>
                        {fetchError === "error" ? (
                          <Button
                            onClick={() => fetchData(true)}
                            size="sm"
                            variant="outline"
                          >
                            {texts?.retry || t("table.retry", "Try again")}
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow>
                    <TableCell
                      className="py-24"
                      colSpan={table.getVisibleLeafColumns().length}
                    >
                      {empty || <Empty />}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </ProTableWrapper>
        </div>
      )}
      {motionProfile &&
        actions?.render &&
        table.getRowModel().rows.map((row) => {
          const host = getWorkspaceHost(row.id);
          return host
            ? createPortal(
                <MemoizedDataRowActions
                  data={row.original}
                  moreLabel={
                    texts?.moreActions || t("table.moreActions", "More actions")
                  }
                  render={actions.render}
                  visibleCount={actions.visibleCount}
                />,
                host,
                row.id
              )
            : null;
        })}
      {paginationEnabled && rowCount > 0 && (
        <Pagination
          motionEnabled={adminMotionEnabled}
          table={table}
          total={rowCount}
          variant={effectiveVariant}
        />
      )}
    </div>
  );
}

function BatchActionBar(props: React.ComponentProps<typeof motion.div>) {
  const present = useIsPresent();
  return (
    <motion.div
      {...props}
      aria-hidden={!present || undefined}
      inert={!present}
    />
  );
}

function toColumnFilters(filters: Record<string, unknown>) {
  return Object.entries(filters)
    .filter(([, value]) => {
      if (value === null || value === undefined) return false;
      return typeof value !== "string" || value.trim().length > 0;
    })
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([id, value]) => ({ id, value })) as ColumnFiltersState;
}

function serializeColumnFilters(filters: ColumnFiltersState) {
  return JSON.stringify(
    filters
      .map((filter) => ({ id: filter.id, value: String(filter.value) }))
      .sort((left, right) => left.id.localeCompare(right.id))
  );
}

function normalizePagination(initial?: Partial<ProTablePagination>) {
  const page = Number(initial?.page);
  const size = Number(initial?.size);
  return {
    pageIndex: Number.isSafeInteger(page) && page > 0 ? page - 1 : 0,
    pageSize: Number.isSafeInteger(size) && size > 0 ? size : 10,
  };
}

function serializePagination(pagination: {
  pageIndex: number;
  pageSize: number;
}) {
  return `${pagination.pageIndex}:${pagination.pageSize}`;
}

function AnimatedTableRow({
  children,
  className,
  feedback,
  focused = false,
  motionEnabled,
  layoutEnabled,
  id,
  rowIndex,
  selected,
  ref,
}: {
  children: React.ReactNode;
  className?: string;
  feedback?: RowFeedback;
  focused?: boolean;
  motionEnabled: boolean;
  layoutEnabled: boolean;
  id: string;
  rowIndex?: number;
  selected: boolean;
  ref?: React.Ref<HTMLTableRowElement>;
}) {
  const presets = useMotionProfile()?.presets;

  return (
    <motion.tr
      animate={{ opacity: 1, x: 0, y: 0 }}
      className={cn(
        "admin-pro-table-row border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
        className ?? "h-13"
      )}
      data-feedback={feedback}
      data-focused={focused ? "true" : undefined}
      data-row-index={rowIndex}
      data-slot="table-row"
      data-state={selected ? "selected" : undefined}
      exit="removed"
      initial={
        motionEnabled && feedback === "added"
          ? { opacity: 0, y: presets?.dataEnter.distance ?? 3 }
          : false
      }
      layout={motionEnabled && layoutEnabled ? "position" : false}
      ref={ref}
      transition={getRowMotionTransition(motionEnabled, presets)}
      variants={{
        removed: rowExit(
          id,
          motionEnabled,
          presets?.dataExit.transition.duration
        ),
      }}
    >
      {children}
    </motion.tr>
  );
}

function getRowMotionTransition(
  enabled: boolean,
  presets?: ResolvedMotionProfile
) {
  if (!enabled) return { duration: 0 };
  if (presets)
    return {
      ...presets.dataEnter.transition,
      layout: presets.dataLayout.transition,
    };
  return {
    duration: 0.18,
    ease: [0.2, 0, 0, 1] as [number, number, number, number],
    layout: {
      duration: 0.22,
      ease: [0.2, 0.8, 0.2, 1] as [number, number, number, number],
    },
  };
}

const MOBILE_IDENTITY_COLUMNS = [
  "name",
  "title",
  "subject",
  "order_no",
  "email",
  "username",
  "platform",
  "user_id",
  "id",
];

function DefaultMobileCard<
  TData extends Record<string, unknown> & { id?: string | number },
>({ row, detailsLimit }: { row: Row<TData>; detailsLimit?: number }) {
  const { t } = useTranslation("components");
  const cells = row
    .getVisibleCells()
    .filter(
      (cell) => !["actions", "selected", "sortable"].includes(cell.column.id)
    );
  const identity =
    MOBILE_IDENTITY_COLUMNS.map((id) =>
      cells.find((cell) => cell.column.id === id)
    ).find(Boolean) || cells[0];
  const details = cells.filter((cell) => cell.id !== identity?.id);
  const visibleDetails =
    detailsLimit === undefined ? details : details.slice(0, detailsLimit);
  const collapsedDetails =
    detailsLimit === undefined ? [] : details.slice(detailsLimit);
  const renderCell = (cell: (typeof cells)[number]) =>
    flexRender(cell.column.columnDef.cell, cell.getContext()) ??
    String(cell.getValue() ?? "—");

  return (
    <div className="admin-mobile-record">
      {identity ? (
        <div className="admin-mobile-record__identity">
          <span className="admin-mobile-record__label">
            {getMobileColumnLabel(
              identity.column.id,
              identity.column.columnDef.header
            )}
          </span>
          <div className="admin-mobile-record__title">
            {renderCell(identity)}
          </div>
        </div>
      ) : null}
      {visibleDetails.length > 0 ? (
        <dl className="admin-mobile-record__details">
          {visibleDetails.map((cell) => (
            <div className="admin-mobile-record__field" key={cell.id}>
              <dt className="admin-mobile-record__label">
                {getMobileColumnLabel(
                  cell.column.id,
                  cell.column.columnDef.header
                )}
              </dt>
              <dd className="admin-mobile-record__value">{renderCell(cell)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {collapsedDetails.length > 0 ? (
        <Collapsible className="admin-mobile-record__disclosure">
          <CollapsibleTrigger asChild>
            <Button
              className="admin-mobile-record__disclosure-trigger group"
              size="sm"
              variant="ghost"
            >
              <span>{t("table.moreDetails", "More details")}</span>
              <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <dl className="admin-mobile-record__details admin-mobile-record__details--collapsed">
              {collapsedDetails.map((cell) => (
                <div className="admin-mobile-record__field" key={cell.id}>
                  <dt className="admin-mobile-record__label">
                    {getMobileColumnLabel(
                      cell.column.id,
                      cell.column.columnDef.header
                    )}
                  </dt>
                  <dd className="admin-mobile-record__value">
                    {renderCell(cell)}
                  </dd>
                </div>
              ))}
            </dl>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}

function getMobileColumnLabel(columnId: string, header: unknown) {
  if (typeof header === "string" || typeof header === "number") {
    return header;
  }
  return columnId
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function createSelectColumn<TData, TValue>(labels: {
  selectAll: string;
  selectRow: string;
}): ColumnDef<TData, TValue> {
  return {
    id: "selected",
    header: ({ table }) => (
      <Checkbox
        aria-label={labels.selectAll}
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        className="admin-pro-table-selection"
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={labels.selectRow}
        checked={row.getIsSelected()}
        className="admin-pro-table-selection"
        onCheckedChange={(value) => row.toggleSelected(!!value)}
      />
    ),
    enableSorting: false,
    enableHiding: false,
  };
}

function DataRowActions<TData>({
  data,
  render,
  moreLabel,
  visibleCount,
}: {
  data: TData;
  render?: (row: TData) => React.ReactNode[];
  moreLabel: string;
  visibleCount?: number;
}) {
  return (
    <RowActions
      items={render?.(data) || []}
      moreLabel={moreLabel}
      visibleCount={visibleCount}
    />
  );
}

// Local refresh UI must not re-render hundreds of closed row workspaces.
// Data, factory and labels are explicit props so changed callbacks never go stale.
const MemoizedDataRowActions = memo(DataRowActions) as typeof DataRowActions;

function RowActions({
  items,
  moreLabel,
  visibleCount = 1,
}: {
  items: React.ReactNode[];
  moreLabel: string;
  visibleCount?: number;
}) {
  const visibleItems = items.filter(Boolean);
  if (visibleItems.length === 0) return null;

  const normalizedVisibleCount = Math.max(1, Math.floor(visibleCount));
  const primary = visibleItems.slice(0, normalizedVisibleCount);
  const secondary = visibleItems.slice(normalizedVisibleCount);

  return (
    <div
      className={cn(
        "admin-row-actions flex items-center justify-end",
        primary.length >= 3 ? "gap-0.5" : "gap-1.5"
      )}
    >
      <div className="flex items-center gap-0.5 [&_[data-slot=button]]:h-8 [&_[data-slot=button]]:px-3">
        {primary}
      </div>
      {secondary.length > 0 ? (
        <Popover>
          <PopoverTrigger asChild>
            <Button
              aria-label={moreLabel}
              size="icon-sm"
              title={moreLabel}
              variant="ghost"
            >
              <MoreHorizontal />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-52 rounded-xl p-1.5 text-center [&_[data-slot=button]]:h-9 [&_[data-slot=button]]:w-full [&_[data-slot=button]]:justify-center [&_[data-slot=button]]:px-3"
            sideOffset={6}
          >
            <div className="grid gap-1">{secondary}</div>
          </PopoverContent>
        </Popover>
      ) : null}
    </div>
  );
}

function getTableHeaderClass(columnId: string) {
  if (["sortable", "selected"].includes(columnId)) {
    return "sticky left-0 z-10 bg-[color-mix(in_srgb,var(--muted)_45%,var(--card))] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] [&:has([role=checkbox])]:pr-2";
  }
  if (columnId === "actions") {
    return "sticky right-0 z-10 w-[116px] min-w-[116px] bg-[color-mix(in_srgb,var(--muted)_45%,var(--card))] text-right shadow-[-2px_0_5px_-2px_rgba(0,0,0,0.1)]";
  }
  return "truncate";
}

function getTableCellClass(columnId: string) {
  if (["sortable", "selected"].includes(columnId)) {
    return "sticky left-0 bg-card shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]";
  }
  if (columnId === "actions") {
    return "sticky right-0 w-[116px] min-w-[116px] bg-card shadow-[-2px_0_5px_-2px_rgba(0,0,0,0.1)]";
  }
  return "truncate";
}
