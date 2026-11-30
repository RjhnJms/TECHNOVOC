export function getPaginationMeta(totalItems: number, currentPage: number, pageSize: number) {
  const safePageSize = Math.max(1, pageSize)
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize))
  const safePage = Math.min(Math.max(1, currentPage), totalPages)
  const startIndex = (safePage - 1) * safePageSize
  const endIndex = Math.min(startIndex + safePageSize, totalItems)
  return { totalPages, safePage, startIndex, endIndex }
}

export function paginateItems<T>(items: readonly T[], currentPage: number, pageSize: number): T[] {
  const { startIndex, endIndex } = getPaginationMeta(items.length, currentPage, pageSize)
  return items.slice(startIndex, endIndex)
}
