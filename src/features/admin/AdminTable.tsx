// Admin Command OS — shared table primitive.
//
// The one dense, table-first surface every rebuilt admin workspace renders
// lists with: sortable columns, client-side search, client-side pagination,
// and honest loading / error / empty states (loading renders skeletons —
// never zeros; error renders a retry — never a silent blank).
//
// Purely presentational: it owns NO queries. Sections pass rows in and keep
// their Convex contracts unchanged.

import { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  Search,
} from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface AdminColumn<T> {
  /** Stable key — also the default sort field identity. */
  key: string;
  header: ReactNode;
  /** Render the row's cell. Keep row content compact — the console is dense. */
  cell: (row: T) => ReactNode;
  /** Enable click-to-sort on this column. */
  sortable?: boolean;
  /** Extract the comparable value for sorting. */
  sortValue?: (row: T) => string | number | null;
  /** Right-align numeric columns. */
  align?: "left" | "right";
  /** Tailwind width hint (e.g. "w-40"). */
  className?: string;
  /** Hide the column below the given breakpoint (mobile record density). */
  hideBelow?: "sm" | "md" | "lg" | "xl";
}

export type AdminSortDir = "asc" | "desc";

const HIDE_BELOW_CLASS: Record<NonNullable<AdminColumn<never>["hideBelow"]>, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
};

export interface AdminTableProps<T> {
  columns: AdminColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  /** Loading — renders skeleton rows, never fake data. */
  loading?: boolean;
  /** Error — renders a retry action when provided. */
  error?: string | null;
  onRetry?: () => void;
  /** Empty-state copy (shown when rows.length === 0 and not loading). */
  emptyIcon?: LucideIcon;
  emptyTitle: string;
  emptyHint?: string;
  /** Controlled search value (the section owns the state so filters can combine). */
  search?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  /** Optional toolbar slot rendered left of the search input (filter chips etc.). */
  toolbar?: ReactNode;
  /** Extra row-level actions bar rendered under the table (e.g. bulk actions). */
  footerNote?: ReactNode;
  /** Page size for client-side pagination (0 disables pagination). */
  pageSize?: number;
  /** Default sort applied before the user clicks a header. */
  initialSort?: { key: string; dir: AdminSortDir };
  /** Compact paddings (default true — the console is dense). */
  dense?: boolean;
  className?: string;
}

export function AdminTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  emptyIcon: EmptyIcon = Inbox,
  emptyTitle,
  emptyHint,
  search,
  onSearchChange,
  searchPlaceholder,
  toolbar,
  footerNote,
  pageSize = 10,
  initialSort,
  dense = true,
  className,
}: AdminTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: AdminSortDir } | null>(
    initialSort ?? null,
  );
  const [page, setPage] = useState(0);

  // A sort column the caller didn't mark sortable falls back to row order.
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [rows, sort, columns]);

  const paging = pageSize > 0 && sorted.length > pageSize;
  const pageCount = paging ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, pageCount - 1);
  const paged = paging
    ? sorted.slice(safePage * pageSize, safePage * pageSize + pageSize)
    : sorted;

  const toggleSort = (col: AdminColumn<T>) => {
    if (!col.sortable) return;
    setSort((prev) =>
      prev?.key === col.key
        ? { key: col.key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key: col.key, dir: "asc" },
    );
    setPage(0);
  };

  const cellPad = dense ? "px-3 py-2.5" : "px-4 py-3";

  return (
    <div className={cn("cmdos-panel overflow-hidden", className)}>
      {/* ── Sticky filter bar ─────────────────────────────────────────── */}
      {(onSearchChange || toolbar) && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-[var(--cmdos-line)] bg-[var(--cmdos-bg-2)]/95 px-3 py-2.5 backdrop-blur-md">
          {toolbar}
          {onSearchChange && (
            <div className="relative ml-auto w-full sm:w-60">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search ?? ""}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setPage(0);
                }}
                placeholder={searchPlaceholder ?? "Search…"}
                aria-label={searchPlaceholder ?? "Search"}
                className="h-8 rounded-lg bg-white/[0.04] pl-8 font-mono text-xs"
              />
            </div>
          )}
        </div>
      )}

      {/* ── Error state — honest failure with a retry ─────────────────── */}
      {error && !loading ? (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-rose-300">{error}</p>
          {onRetry && (
            <Button variant="outline" size="sm" className="rounded-lg bg-white/[0.04] font-mono text-[10px]" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      ) : loading ? (
        /* ── Loading state — skeletons, never zeros ───────────────────── */
        <div aria-hidden="true" className="flex flex-col gap-0">
          {Array.from({ length: Math.min(pageSize || 6, 6) }).map((_, i) => (
            <div
              key={i}
              className="flex items-center gap-4 border-b border-[var(--cmdos-line)] px-3 py-3.5"
              style={{ opacity: 1 - i * 0.13 }}
            >
              <div className="cmdos-skeleton h-9 flex-1" />
              <div className="cmdos-skeleton hidden h-9 w-28 sm:block" />
              <div className="cmdos-skeleton hidden h-9 w-20 md:block" />
            </div>
          ))}
          <p className="sr-only" role="status">Loading…</p>
        </div>
      ) : paged.length === 0 ? (
        /* ── Empty state ───────────────────────────────────────────────── */
        <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <div className="flex size-11 items-center justify-center rounded-xl border border-[var(--cmdos-line)] bg-white/[0.03] text-muted-foreground">
            <EmptyIcon className="size-5" />
          </div>
          <p className="text-sm font-semibold text-foreground">{emptyTitle}</p>
          {emptyHint && (
            <p className="max-w-sm text-[12px] leading-relaxed text-muted-foreground">{emptyHint}</p>
          )}
        </div>
      ) : (
        /* ── Table ─────────────────────────────────────────────────────── */
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-[var(--cmdos-line)]">
                {columns.map((col) => {
                  const active = sort?.key === col.key;
                  const SortIcon = !col.sortable
                    ? null
                    : active
                      ? sort!.dir === "asc"
                        ? ArrowUp
                        : ArrowDown
                      : ArrowUpDown;
                  return (
                    <TableHead
                      key={col.key}
                      className={cn(
                        "h-9 whitespace-nowrap font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground",
                        col.align === "right" && "text-right",
                        col.hideBelow && HIDE_BELOW_CLASS[col.hideBelow],
                        col.sortable && "cursor-pointer select-none hover:text-foreground",
                        col.className,
                      )}
                      onClick={col.sortable ? () => toggleSort(col) : undefined}
                      aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    >
                      <span className={cn("inline-flex items-center gap-1", col.align === "right" && "flex-row-reverse")}>
                        {col.header}
                        {SortIcon && <SortIcon className={cn("size-3", active ? "text-primary" : "text-muted-foreground/50")} />}
                      </span>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((row) => (
                <TableRow key={rowKey(row)} className="border-[var(--cmdos-line)] hover:bg-white/[0.04]">
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      className={cn(
                        "align-middle",
                        cellPad,
                        col.align === "right" && "text-right",
                        col.hideBelow && HIDE_BELOW_CLASS[col.hideBelow],
                        col.className,
                      )}
                    >
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* ── Footer: pagination + count + caller note ──────────────────── */}
      {(paging || footerNote || (!loading && !error && rows.length > 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cmdos-line)] px-3 py-2">
          <p className="font-mono text-[10px] text-muted-foreground/70">
            {loading
              ? "…"
              : paging
                ? `${safePage * pageSize + 1}–${Math.min((safePage + 1) * pageSize, sorted.length)} of ${sorted.length}`
                : `${sorted.length} shown`}
          </p>
          {footerNote}
          {paging && (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                aria-label="Previous page"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                {safePage + 1}/{pageCount}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 rounded-lg text-muted-foreground hover:text-foreground"
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                disabled={safePage >= pageCount - 1}
                aria-label="Next page"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Small shared bits used by rebuilt sections ──────────────────────── */

/** The console's standard chip filter button (status filters, tabs). */
export function AdminFilterChip({
  active,
  onClick,
  children,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "interactive-press cursor-pointer rounded-lg px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wide transition-colors",
        active
          ? "bg-primary/15 text-primary shadow-[inset_0_0_0_1px_var(--cmdos-gold-line)]"
          : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The console's standard "action in flight" inline spinner. */
export function AdminBusy({ className }: { className?: string }) {
  return <Loader2 className={cn("size-3.5 animate-spin", className)} />;
}
