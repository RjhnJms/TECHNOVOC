import { ChevronLeft, ChevronRight } from "lucide-react"
import { getPaginationMeta } from "../utils/pagination"

interface PaginationProps {
  currentPage: number
  totalItems: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  itemLabel?: string
}

function buildPageNumbers(current: number, total: number): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const pages: (number | "ellipsis")[] = [1]
  const left = Math.max(2, current - 1)
  const right = Math.min(total - 1, current + 1)

  if (left > 2) pages.push("ellipsis")
  for (let p = left; p <= right; p++) pages.push(p)
  if (right < total - 1) pages.push("ellipsis")
  pages.push(total)

  return pages
}

export default function Pagination({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel = "items",
}: PaginationProps) {
  if (totalItems === 0) return null

  const { totalPages, safePage, startIndex, endIndex } = getPaginationMeta(
    totalItems,
    currentPage,
    pageSize
  )
  const pageNumbers = buildPageNumbers(safePage, totalPages)

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "12px",
        paddingTop: "14px",
        marginTop: "12px",
        borderTop: "1px solid #f3f4f6",
        fontSize: "13px",
        color: "#6b7280",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
        <span>
          Showing <strong style={{ color: "#111827" }}>{startIndex + 1}</strong>–
          <strong style={{ color: "#111827" }}>{endIndex}</strong> of{" "}
          <strong style={{ color: "#111827" }}>{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={e => onPageSizeChange(Number(e.target.value))}
              style={{
                padding: "4px 8px",
                borderRadius: "6px",
                border: "1px solid #e5e7eb",
                backgroundColor: "white",
                color: "#374151",
                fontSize: "12px",
                fontWeight: "600",
                cursor: "pointer",
                outline: "none",
              }}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map(size => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: "4px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => onPageChange(safePage - 1)}
            disabled={safePage <= 1}
            style={navButtonStyle(safePage <= 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
            Prev
          </button>

          {pageNumbers.map((entry, idx) =>
            entry === "ellipsis" ? (
              <span key={`ellipsis-${idx}`} style={{ padding: "0 6px", color: "#9ca3af" }}>
                ...
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-current={entry === safePage ? "page" : undefined}
                style={{
                  minWidth: "32px",
                  height: "32px",
                  padding: "0 8px",
                  borderRadius: "6px",
                  border: entry === safePage ? "1px solid #111827" : "1px solid #e5e7eb",
                  backgroundColor: entry === safePage ? "#111827" : "white",
                  color: entry === safePage ? "white" : "#374151",
                  fontWeight: entry === safePage ? "700" : "600",
                  fontSize: "12px",
                  cursor: entry === safePage ? "default" : "pointer",
                }}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => onPageChange(safePage + 1)}
            disabled={safePage >= totalPages}
            style={navButtonStyle(safePage >= totalPages)}
            aria-label="Next page"
          >
            Next
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

function navButtonStyle(disabled: boolean): React.CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    height: "32px",
    padding: "0 10px",
    borderRadius: "6px",
    border: "1px solid #e5e7eb",
    backgroundColor: disabled ? "#f9fafb" : "white",
    color: disabled ? "#9ca3af" : "#374151",
    fontWeight: "600",
    fontSize: "12px",
    cursor: disabled ? "not-allowed" : "pointer",
  }
}
