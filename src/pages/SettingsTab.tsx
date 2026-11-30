import { useState, useEffect, useCallback, useMemo } from "react"
import {
  compareSections,
  fetchExamAccessCodes,
  fetchLabCodeUsage,
  generateBatchCode,
  getStudentSectionGroup,
  isLabAccessCodeRequired,
  revokeBatchCode,
  setLabAccessCodeRequired,
  DEFAULT_BATCH_SIZE,
  type ExamAccessCodeRow,
  type LabCodeUsageRow,
} from "../utils/examAccessCode"
import {
  STUDENT_SECTIONS,
  STUDENT_TYPES,
  fetchSections,
  getStudentTypeBadgeStyle,
} from "../utils/studentProfile"
import { KeyRound, Loader2, RefreshCw, ShieldCheck, Copy, Check, Users, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react"
import ConfirmDialog from "../components/ConfirmDialog"
import Pagination from "../components/Pagination"
import { paginateItems } from "../utils/pagination"
import { getStartYear } from "../utils/schoolYear"

interface Props {
  schoolYearFilter: string
}

const ALL_SECTIONS_TARGET = "__all_sections__"
const GENERAL_SECTION_TARGET = "__general__"

type CodeSortOption =
  | "newest"
  | "oldest"
  | "section_asc"
  | "section_desc"
  | "usage_desc"
  | "available"

type UsageSortOption =
  | "newest"
  | "oldest"
  | "section_asc"
  | "section_desc"
  | "name_asc"
  | "name_desc"
  | "code_asc"

export default function SettingsTab({ schoolYearFilter }: Props) {
  const [requireLabCode, setRequireLabCode] = useState(false)
  const [settingsLoading, setSettingsLoading] = useState(true)
  const [savingSetting, setSavingSetting] = useState(false)
  const [codes, setCodes] = useState<ExamAccessCodeRow[]>([])
  const [codeUsage, setCodeUsage] = useState<LabCodeUsageRow[]>([])
  const [codesLoading, setCodesLoading] = useState(true)
  const [sectionSchemaMissing, setSectionSchemaMissing] = useState(false)
  const [sectionNames, setSectionNames] = useState<string[]>(() => [...STUDENT_SECTIONS])
  const [targetSection, setTargetSection] = useState<string>(STUDENT_SECTIONS[0])
  const [codeSectionFilter, setCodeSectionFilter] = useState<string>("all")
  const [codeSortBy, setCodeSortBy] = useState<CodeSortOption>("section_asc")
  const [codesPage, setCodesPage] = useState(1)
  const [codesPageSize, setCodesPageSize] = useState(10)
  const [usageFilter, setUsageFilter] = useState<"all" | "active" | "completed">("all")
  const [usageSectionFilter, setUsageSectionFilter] = useState<string>("all")
  const [usageSortBy, setUsageSortBy] = useState<UsageSortOption>("newest")
  const [usagePage, setUsagePage] = useState(1)
  const [usagePageSize, setUsagePageSize] = useState(10)
  const [generating, setGenerating] = useState(false)
  const [batchCount, setBatchCount] = useState(1)
  const [batchSize, setBatchSize] = useState(DEFAULT_BATCH_SIZE)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [showGenerateConfirm, setShowGenerateConfirm] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<ExamAccessCodeRow | null>(null)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)

  const applyLoadedCodes = useCallback((
    codesResult: Awaited<ReturnType<typeof fetchExamAccessCodes>>,
    usage: LabCodeUsageRow[],
    sectionsResult: Awaited<ReturnType<typeof fetchSections>>
  ) => {
    setCodes(codesResult.codes)
    setSectionSchemaMissing(codesResult.sectionSchemaMissing)
    setCodeUsage(usage)
    const loadedNames = sectionsResult.sections.map(s => s.name)
    if (loadedNames.length > 0) {
      setSectionNames(loadedNames)
      setTargetSection(prev => {
        if (
          prev === ALL_SECTIONS_TARGET ||
          prev === GENERAL_SECTION_TARGET ||
          loadedNames.includes(prev) ||
          (STUDENT_TYPES as readonly string[]).includes(prev)
        ) {
          return prev
        }
        return loadedNames[0]
      })
    }
  }, [])

  const loadCodes = useCallback(async () => {
    setCodesLoading(true)
    const [codesResult, usage, sectionsResult] = await Promise.all([
      fetchExamAccessCodes(),
      fetchLabCodeUsage(),
      fetchSections(),
    ])
    applyLoadedCodes(codesResult, usage, sectionsResult)
    setCodesLoading(false)
  }, [applyLoadedCodes])

  useEffect(() => {
    let active = true
    void Promise.all([
      isLabAccessCodeRequired(),
      fetchExamAccessCodes(),
      fetchLabCodeUsage(),
      fetchSections(),
    ]).then(([required, codesResult, usage, sectionsResult]) => {
      if (!active) return
      setRequireLabCode(required)
      setSettingsLoading(false)
      applyLoadedCodes(codesResult, usage, sectionsResult)
      setCodesLoading(false)
    })
    return () => {
      active = false
    }
  }, [applyLoadedCodes])

  const otherStudentTypes = useMemo(
    () => STUDENT_TYPES.filter(t => t !== "Regular"),
    []
  )

  const allSectionChoices = useMemo(() => {
    const names = new Set<string>(sectionNames)
    for (const c of codes) {
      if (c.section && !(otherStudentTypes as readonly string[]).includes(c.section)) {
        names.add(c.section)
      }
    }
    for (const u of codeUsage) {
      if (u.student_section) names.add(u.student_section)
    }
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [sectionNames, codes, codeUsage, otherStudentTypes])

  const toggleRequireLabCode = async () => {
    setSavingSetting(true)
    const next = !requireLabCode
    const err = await setLabAccessCodeRequired(next)
    if (err) {
      alert(`Could not save setting: ${err}\n\nRun supabase/exam_access_codes.sql in your Supabase SQL editor if tables are missing.`)
    } else {
      setRequireLabCode(next)
    }
    setSavingSetting(false)
  }

  const handleGenerateBatches = () => {
    setStatusNotice(null)
    setShowGenerateConfirm(true)
  }

  const doGenerateBatches = async () => {
    setShowGenerateConfirm(false)
    const isAllSections = targetSection === ALL_SECTIONS_TARGET
    const count = Math.max(1, Math.min(isAllSections ? 10 : 20, batchCount))
    const size = Math.max(1, Math.min(100, batchSize))

    const targetList: (string | null)[] = isAllSections
      ? sectionNames
      : [targetSection === GENERAL_SECTION_TARGET ? null : targetSection]

    setGenerating(true)
    let failed = 0
    let firstError = ""
    const created: { code: string; section: string | null }[] = []

    for (const sec of targetList) {
      for (let i = 0; i < count; i++) {
        const result = await generateBatchCode(size, sec)
        if ("error" in result) {
          failed++
          if (!firstError) firstError = result.error
        } else {
          created.push(result)
        }
      }
    }

    setGenerating(false)
    await loadCodes()

    if (failed > 0) {
      alert(
        created.length > 0
          ? `Created ${created.length} code(s). ${failed} failed: ${firstError}`
          : `Could not create batch code(s): ${firstError}`
      )
    } else if (created.length === 1) {
      const label = created[0].section ? `section ${created[0].section}` : "any section"
      setStatusNotice(
        `Created batch code ${created[0].code} for ${label} (up to ${size} students).`
      )
    } else if (created.length > 1) {
      setStatusNotice(
        isAllSections
          ? `Created ${created.length} batch codes across ${targetList.length} sections (up to ${size} students per code).`
          : `Created ${created.length} batch codes for ${targetList[0] || "any section"} (up to ${size} students per code).`
      )
    }
  }

  const handleRevoke = (row: ExamAccessCodeRow) => {
    setRevokeTarget(row)
  }

  const doRevoke = async () => {
    if (!revokeTarget) return
    setRevokeTarget(null)
    const err = await revokeBatchCode(revokeTarget.id)
    if (err) alert(err)
    else await loadCodes()
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 2000)
    } catch {
      alert(`Code: ${code}`)
    }
  }

  const activeCodes = codes.filter(c => (c.redemption_count || 0) < c.max_uses)
  const totalSlotsLeft = activeCodes.reduce(
    (sum, c) => sum + (c.max_uses - (c.redemption_count || 0)),
    0
  )

  const filteredAndSortedCodes = useMemo(() => {
    const filtered = codes.filter(row => {
      if (codeSectionFilter === "all") return true
      if (codeSectionFilter === GENERAL_SECTION_TARGET) return !row.section
      return (row.section || "").toLowerCase() === codeSectionFilter.toLowerCase()
    })

    return [...filtered].sort((a, b) => {
      const usedA = a.redemption_count || 0
      const usedB = b.redemption_count || 0
      const leftA = Math.max(0, a.max_uses - usedA)
      const leftB = Math.max(0, b.max_uses - usedB)

      switch (codeSortBy) {
        case "section_asc":
          return (
            compareSections(a.section, b.section, "asc") ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        case "section_desc":
          return (
            compareSections(a.section, b.section, "desc") ||
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )
        case "oldest":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        case "usage_desc":
          return usedB - usedA || compareSections(a.section, b.section, "asc")
        case "available":
          return leftB - leftA || compareSections(a.section, b.section, "asc")
        case "newest":
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
    })
  }, [codes, codeSectionFilter, codeSortBy])

  const yearUsage = useMemo(
    () =>
      schoolYearFilter === "all"
        ? codeUsage
        : codeUsage.filter(u => getStartYear(u.school_year) === getStartYear(schoolYearFilter)),
    [codeUsage, schoolYearFilter]
  )

  const activeInLab = yearUsage.filter(u => u.status === "active")

  const filteredUsage = useMemo(() => {
    const filtered = yearUsage.filter(u => {
      const matchesStatus = usageFilter === "all" || u.status === usageFilter
      if (!matchesStatus) return false

      if (usageSectionFilter === "all") return true
      const group = getStudentSectionGroup({ section: u.student_section, student_type: u.student_type })
      if (usageSectionFilter === "none") return !group
      return (group || "").toLowerCase() === usageSectionFilter.toLowerCase()
    })

    return [...filtered].sort((a, b) => {
      const groupA = getStudentSectionGroup({ section: a.student_section, student_type: a.student_type })
      const groupB = getStudentSectionGroup({ section: b.student_section, student_type: b.student_type })

      switch (usageSortBy) {
        case "section_asc":
          return compareSections(groupA, groupB, "asc") || a.student_name.localeCompare(b.student_name)
        case "section_desc":
          return compareSections(groupA, groupB, "desc") || a.student_name.localeCompare(b.student_name)
        case "name_asc":
          return a.student_name.localeCompare(b.student_name)
        case "name_desc":
          return b.student_name.localeCompare(a.student_name)
        case "code_asc":
          return a.code.localeCompare(b.code) || a.student_name.localeCompare(b.student_name)
        case "oldest":
          return new Date(a.used_at).getTime() - new Date(b.used_at).getTime()
        case "newest":
        default:
          return new Date(b.used_at).getTime() - new Date(a.used_at).getTime()
      }
    })
  }, [yearUsage, usageFilter, usageSectionFilter, usageSortBy])

  const toggleCodeSectionSort = () => {
    setCodeSortBy(prev => (prev === "section_asc" ? "section_desc" : "section_asc"))
  }

  const toggleUsageSectionSort = () => {
    setUsageSortBy(prev => (prev === "section_asc" ? "section_desc" : "section_asc"))
  }

  const isAllSectionsTarget = targetSection === ALL_SECTIONS_TARGET
  const effectiveBatchCount = Math.max(1, Math.min(isAllSectionsTarget ? 10 : 20, batchCount))
  const effectiveBatchSize = Math.max(1, Math.min(100, batchSize))

  const generateConfirmMessage = isAllSectionsTarget
    ? `Generate ${effectiveBatchCount} batch code(s) for each of the ${sectionNames.length} sections (${effectiveBatchCount * sectionNames.length} codes total)? Each code can be used by up to ${effectiveBatchSize} students in its assigned section.`
    : targetSection === GENERAL_SECTION_TARGET
      ? `Generate ${effectiveBatchCount} general batch code(s) usable by any section? Each code can be used by up to ${effectiveBatchSize} students.`
      : `Generate ${effectiveBatchCount} batch code(s) for ${targetSection}? Each code can only be used by up to ${effectiveBatchSize} students in ${targetSection}.`

  return (
    <div>
      <div style={{ marginBottom: "24px" }}>
        <h2 style={{ fontWeight: "700", fontSize: "22px", margin: "0 0 4px" }}>System Settings</h2>
        <p style={{ color: "#6b7280", margin: 0 }}>
          Control laboratory-only exam access with section-specific batch codes
        </p>
      </div>

      <div style={card}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "16px" }}>
          <div style={{ backgroundColor: "#eff6ff", borderRadius: "10px", padding: "12px", color: "#1d4ed8" }}>
            <ShieldCheck size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontWeight: "700", margin: "0 0 6px", fontSize: "16px" }}>Require laboratory access code</p>
            <p style={{ color: "#6b7280", fontSize: "14px", margin: "0 0 16px", lineHeight: 1.5 }}>
              When enabled, students must enter a batch code (issued in the computer laboratory for their section) before
              they can start the assessment. Each code supports up to {DEFAULT_BATCH_SIZE} students by default.
            </p>
            <button
              type="button"
              onClick={toggleRequireLabCode}
              disabled={settingsLoading || savingSetting}
              style={{
                padding: "10px 20px",
                borderRadius: "8px",
                border: "none",
                cursor: settingsLoading || savingSetting ? "not-allowed" : "pointer",
                fontWeight: "600",
                backgroundColor: requireLabCode ? "#dc2626" : "#111827",
                color: "white",
                opacity: settingsLoading || savingSetting ? 0.7 : 1,
              }}
            >
              {savingSetting ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Loader2 size={16} />
                  Saving...
                </span>
              ) : settingsLoading ? (
                "Loading..."
              ) : requireLabCode ? (
                "Disable laboratory codes"
              ) : (
                "Enable laboratory codes"
              )}
            </button>
            <p style={{ margin: "12px 0 0", fontSize: "13px", color: requireLabCode ? "#15803d" : "#9ca3af" }}>
              Status: {settingsLoading ? "..." : requireLabCode ? "Enabled — students must enter a batch code" : "Disabled — students can start without a code"}
            </p>
          </div>
        </div>
      </div>

      <div style={{ ...card, marginTop: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <p style={{ fontWeight: "700", margin: "0 0 4px", fontSize: "16px", display: "flex", alignItems: "center", gap: 8 }}>
              <KeyRound size={18} />
              Laboratory batch codes
            </p>
            <p style={{ color: "#6b7280", fontSize: "13px", margin: 0 }}>
              Issue separate batch codes per section so students can only start an assessment using their own section&apos;s code.
            </p>
            {activeCodes.length > 0 && (
              <p style={{ color: "#15803d", fontSize: "13px", margin: "8px 0 0", fontWeight: "600" }}>
                {activeCodes.length} active batch(es) · {totalSlotsLeft} student slot(s) remaining
              </p>
            )}
          </div>
          <button type="button" onClick={loadCodes} style={btnSecondary}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>

        {sectionSchemaMissing && (
          <div
            style={{
              backgroundColor: "#fffbeb",
              border: "1px solid #fde68a",
              color: "#92400e",
              padding: "10px 14px",
              borderRadius: "8px",
              fontSize: "13px",
              marginBottom: "16px",
            }}
          >
            Run <code>supabase/exam_access_codes_section_migration.sql</code> in your Supabase SQL Editor to enable issuing and saving batch codes per section.
          </div>
        )}

        {statusNotice && (
          <div
            style={{
              backgroundColor: "#f0fdf4",
              border: "1px solid #bbf7d0",
              color: "#15803d",
              padding: "10px 14px",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: "600",
              marginBottom: "16px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              style={{ background: "none", border: "none", color: "#15803d", cursor: "pointer", fontWeight: "700", fontSize: "12px" }}
            >
              Dismiss
            </button>
          </div>
        )}

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "18px", alignItems: "flex-end" }}>
          <div style={{ minWidth: "220px", flex: "1 1 220px", maxWidth: "320px" }}>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "#6b7280", display: "block", marginBottom: "4px" }}>
              Section / Group
            </label>
            <select
              value={targetSection}
              onChange={e => setTargetSection(e.target.value)}
              style={{ ...inputStyle, width: "100%", backgroundColor: "white" }}
              aria-label="Target section for batch codes"
            >
              <option value={ALL_SECTIONS_TARGET}>
                All sections ({sectionNames.length} separate codes)
              </option>
              <optgroup label="Sections">
                {sectionNames.map(sec => (
                  <option key={sec} value={sec}>{sec}</option>
                ))}
              </optgroup>
              <optgroup label="Other Student Types">
                {otherStudentTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </optgroup>
              <optgroup label="General">
                <option value={GENERAL_SECTION_TARGET}>Any section (General)</option>
              </optgroup>
            </select>
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "#6b7280", display: "block", marginBottom: "4px" }}>
              Students per code
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={batchSize}
              onChange={e => setBatchSize(Number(e.target.value) || DEFAULT_BATCH_SIZE)}
              style={{ ...inputStyle, width: "120px" }}
            />
          </div>
          <div>
            <label style={{ fontSize: "12px", fontWeight: "600", color: "#6b7280", display: "block", marginBottom: "4px" }}>
              {isAllSectionsTarget ? "Codes per section" : "Number of codes"}
            </label>
            <input
              type="number"
              min={1}
              max={isAllSectionsTarget ? 10 : 20}
              value={batchCount}
              onChange={e => setBatchCount(Number(e.target.value) || 1)}
              style={{ ...inputStyle, width: "120px" }}
            />
          </div>
          <button type="button" onClick={handleGenerateBatches} disabled={generating} style={btnPrimary}>
            {generating ? "Generating..." : "Generate batch code(s)"}
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "10px",
            flexWrap: "wrap",
            padding: "12px 0",
            borderTop: "1px solid #f3f4f6",
            marginBottom: "8px",
          }}
        >
          <span style={{ fontSize: "13px", color: "#6b7280" }}>
            Showing {filteredAndSortedCodes.length} of {codes.length} batch code{codes.length === 1 ? "" : "s"}
          </span>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <select
              value={codeSectionFilter}
              onChange={e => {
                setCodeSectionFilter(e.target.value)
                setCodesPage(1)
              }}
              style={{ ...inputStyle, width: "auto", minWidth: "170px", backgroundColor: "white", padding: "8px 12px" }}
              aria-label="Filter batch codes by section"
            >
              <option value="all">All sections</option>
              <optgroup label="Sections">
                {allSectionChoices.map(sec => (
                  <option key={sec} value={sec}>{sec}</option>
                ))}
              </optgroup>
              <optgroup label="Other Student Types">
                {otherStudentTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </optgroup>
              <optgroup label="General">
                <option value={GENERAL_SECTION_TARGET}>Any section (General)</option>
              </optgroup>
            </select>
            <select
              value={codeSortBy}
              onChange={e => {
                setCodeSortBy(e.target.value as CodeSortOption)
                setCodesPage(1)
              }}
              style={{ ...inputStyle, width: "auto", minWidth: "190px", backgroundColor: "white", padding: "8px 12px" }}
              aria-label="Sort batch codes"
            >
              <option value="section_asc">Sort: Section A-Z</option>
              <option value="section_desc">Sort: Section Z-A</option>
              <option value="newest">Sort: Newest first</option>
              <option value="oldest">Sort: Oldest first</option>
              <option value="usage_desc">Sort: Most used</option>
              <option value="available">Sort: Available slots first</option>
            </select>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                <th style={thStyle}>Code</th>
                <th style={thStyle}>
                  <button
                    type="button"
                    onClick={toggleCodeSectionSort}
                    style={sortHeaderBtnStyle}
                    title="Sort by section"
                  >
                    Section
                    <SortDirectionIcon active={codeSortBy === "section_asc" || codeSortBy === "section_desc"} dir={codeSortBy === "section_desc" ? "desc" : "asc"} />
                  </button>
                </th>
                <th style={thStyle}>Usage</th>
                <th style={thStyle}>Created</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {codesLoading ? (
                <tr>
                  <td colSpan={6} style={{ padding: "24px", textAlign: "center", color: "#9ca3af" }}>Loading codes...</td>
                </tr>
              ) : filteredAndSortedCodes.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "24px", textAlign: "center", color: "#9ca3af" }}>
                    {codes.length === 0
                      ? "No batch codes yet. Select a section and generate codes for each lab session."
                      : "No batch codes match the selected section filter."}
                  </td>
                </tr>
              ) : (
                paginateItems(filteredAndSortedCodes, codesPage, codesPageSize).map(row => {
                  const used = row.redemption_count || 0
                  const full = used >= row.max_uses
                  return (
                    <tr key={row.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                      <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: "700", letterSpacing: "0.08em" }}>
                        {row.code}
                      </td>
                      <td style={tdStyle}>
                        <SectionBadge section={row.section} />
                      </td>
                      <td style={tdStyle}>
                        {used} / {row.max_uses} students
                      </td>
                      <td style={{ ...tdStyle, color: "#6b7280" }}>
                        {new Date(row.created_at).toLocaleString()}
                      </td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: "600",
                            padding: "4px 10px",
                            borderRadius: "12px",
                            backgroundColor: full ? "#f3f4f6" : "#dcfce7",
                            color: full ? "#6b7280" : "#15803d",
                          }}
                        >
                          {full ? "Full" : "Available"}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: "flex", gap: "6px" }}>
                          <button type="button" onClick={() => copyCode(row.code)} style={btnSmall}>
                            {copiedCode === row.code ? <Check size={14} /> : <Copy size={14} />}
                            {copiedCode === row.code ? "Copied" : "Copy"}
                          </button>
                          <button type="button" onClick={() => handleRevoke(row)} style={{ ...btnSmall, color: "#dc2626" }}>
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        {!codesLoading && (
          <Pagination
            currentPage={codesPage}
            totalItems={filteredAndSortedCodes.length}
            pageSize={codesPageSize}
            onPageChange={setCodesPage}
            onPageSizeChange={size => {
              setCodesPageSize(size)
              setCodesPage(1)
            }}
            itemLabel="codes"
          />
        )}
      </div>

      <div style={{ ...card, marginTop: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <p style={{ fontWeight: "700", margin: "0 0 4px", fontSize: "16px", display: "flex", alignItems: "center", gap: 8 }}>
              <Users size={18} />
              Students using laboratory codes
            </p>
            <p style={{ color: "#6b7280", fontSize: "13px", margin: 0 }}>
              Students who started the exam with a batch code. <strong>In lab</strong> means they have not submitted yet.
            </p>
            {!codesLoading && (
              <p style={{ color: "#1d4ed8", fontSize: "13px", margin: "8px 0 0", fontWeight: "600" }}>
                {activeInLab.length} currently in lab · {yearUsage.length} total redemption(s)
                {schoolYearFilter !== "all" && ` · ${schoolYearFilter}`}
              </p>
            )}
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <select
              value={usageSectionFilter}
              onChange={e => {
                setUsageSectionFilter(e.target.value)
                setUsagePage(1)
              }}
              style={{ ...inputStyle, width: "auto", minWidth: "150px", backgroundColor: "white" }}
              aria-label="Filter students using codes by section"
            >
              <option value="all">All sections</option>
              <optgroup label="Sections">
                {allSectionChoices.map(sec => (
                  <option key={sec} value={sec}>{sec}</option>
                ))}
              </optgroup>
              <optgroup label="Other Student Types">
                {otherStudentTypes.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </optgroup>
              <option value="none">No section</option>
            </select>
            <select
              value={usageFilter}
              onChange={e => {
                setUsageFilter(e.target.value as typeof usageFilter)
                setUsagePage(1)
              }}
              style={{ ...inputStyle, width: "auto", minWidth: "140px", backgroundColor: "white" }}
              aria-label="Filter students by status"
            >
              <option value="all">All students</option>
              <option value="active">In lab only</option>
              <option value="completed">Submitted only</option>
            </select>
            <select
              value={usageSortBy}
              onChange={e => {
                setUsageSortBy(e.target.value as UsageSortOption)
                setUsagePage(1)
              }}
              style={{ ...inputStyle, width: "auto", minWidth: "180px", backgroundColor: "white" }}
              aria-label="Sort students using codes"
            >
              <option value="newest">Sort: Newest started</option>
              <option value="oldest">Sort: Oldest started</option>
              <option value="section_asc">Sort: Section A-Z</option>
              <option value="section_desc">Sort: Section Z-A</option>
              <option value="name_asc">Sort: Student A-Z</option>
              <option value="name_desc">Sort: Student Z-A</option>
              <option value="code_asc">Sort: Batch code A-Z</option>
            </select>
            <button type="button" onClick={loadCodes} style={btnSecondary}>
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
            <thead>
              <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                <th style={thStyle}>Student</th>
                <th style={thStyle}>LRN</th>
                <th style={thStyle}>
                  <button
                    type="button"
                    onClick={toggleUsageSectionSort}
                    style={sortHeaderBtnStyle}
                    title="Sort by section"
                  >
                    Section
                    <SortDirectionIcon active={usageSortBy === "section_asc" || usageSortBy === "section_desc"} dir={usageSortBy === "section_desc" ? "desc" : "asc"} />
                  </button>
                </th>
                <th style={thStyle}>School year</th>
                <th style={thStyle}>Batch code</th>
                <th style={thStyle}>Started</th>
                <th style={thStyle}>Status</th>
              </tr>
            </thead>
            <tbody>
              {codesLoading ? (
                <tr>
                  <td colSpan={7} style={{ padding: "24px", textAlign: "center", color: "#9ca3af" }}>Loading...</td>
                </tr>
              ) : filteredUsage.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: "24px", textAlign: "center", color: "#9ca3af" }}>
                    {usageFilter === "active"
                      ? "No students are currently in the lab matching these filters."
                      : usageFilter === "completed"
                        ? "No submitted assessments matching these filters yet."
                        : "No students match the selected filters yet."}
                  </td>
                </tr>
              ) : (
                paginateItems(filteredUsage, usagePage, usagePageSize).map(row => {
                  const displayGroup = getStudentSectionGroup({
                    section: row.student_section,
                    student_type: row.student_type,
                  })
                  const isOtherType =
                    !row.student_section &&
                    !!row.student_type &&
                    row.student_type !== "Regular"

                  return (
                    <tr
                      key={row.redemption_id}
                      style={{
                        borderBottom: "1px solid #f3f4f6",
                        backgroundColor: row.status === "active" ? "#f0fdf4" : undefined,
                      }}
                    >
                      <td style={{ ...tdStyle, fontWeight: "600" }}>{row.student_name}</td>
                      <td style={{ ...tdStyle, fontFamily: "monospace" }}>{row.lrn}</td>
                      <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                        {isOtherType ? (
                          <span
                            style={{
                              padding: "4px 10px",
                              borderRadius: "12px",
                              fontSize: "12px",
                              ...getStudentTypeBadgeStyle(row.student_type),
                            }}
                          >
                            {row.student_type}
                          </span>
                        ) : displayGroup ? (
                          <span style={{ fontWeight: "600", color: "#111827" }}>{displayGroup}</span>
                        ) : (
                          <span style={{ color: "#9ca3af", fontSize: "12px" }}>—</span>
                        )}
                      </td>
                      <td style={{ ...tdStyle, color: "#6b7280" }}>{row.school_year}</td>
                      <td style={{ ...tdStyle, fontFamily: "monospace", fontWeight: "700", letterSpacing: "0.06em" }}>
                        {row.code}
                      </td>
                      <td style={{ ...tdStyle, color: "#6b7280" }}>
                        {new Date(row.used_at).toLocaleString()}
                      </td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: "600",
                            padding: "4px 10px",
                            borderRadius: "12px",
                            backgroundColor: row.status === "active" ? "#dcfce7" : "#eff6ff",
                            color: row.status === "active" ? "#15803d" : "#1d4ed8",
                          }}
                        >
                          {row.status === "active" ? "In lab" : "Submitted"}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
        {!codesLoading && (
          <Pagination
            currentPage={usagePage}
            totalItems={filteredUsage.length}
            pageSize={usagePageSize}
            onPageChange={setUsagePage}
            onPageSizeChange={size => {
              setUsagePageSize(size)
              setUsagePage(1)
            }}
            itemLabel="redemptions"
          />
        )}
      </div>

      <ConfirmDialog
        open={showGenerateConfirm}
        title="Generate Batch Codes"
        message={generateConfirmMessage}
        confirmLabel="Generate"
        variant="info"
        onConfirm={doGenerateBatches}
        onCancel={() => setShowGenerateConfirm(false)}
      />
      <ConfirmDialog
        open={revokeTarget !== null}
        title="Remove Batch Code"
        message={revokeTarget && (revokeTarget.redemption_count || 0) > 0
          ? `This code was used by ${revokeTarget.redemption_count} student(s). Remove it anyway? Those students cannot start without a new code.`
          : "Remove this unused batch code?"
        }
        confirmLabel="Remove"
        variant="danger"
        onConfirm={doRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  )
}

function SectionBadge({ section }: { section: string | null }) {
  if (!section) {
    return (
      <span
        style={{
          fontSize: "12px",
          fontWeight: "600",
          padding: "4px 10px",
          borderRadius: "12px",
          backgroundColor: "#f3f4f6",
          color: "#6b7280",
        }}
      >
        Any section
      </span>
    )
  }

  if (section === "Transferee" || section === "Balik Skwela") {
    return (
      <span
        style={{
          fontSize: "12px",
          padding: "4px 10px",
          borderRadius: "12px",
          ...getStudentTypeBadgeStyle(section),
        }}
      >
        {section}
      </span>
    )
  }

  return (
    <span
      style={{
        fontSize: "12px",
        fontWeight: "700",
        padding: "4px 10px",
        borderRadius: "12px",
        backgroundColor: "#eff6ff",
        color: "#1d4ed8",
      }}
    >
      {section}
    </span>
  )
}

function SortDirectionIcon({ active, dir }: { active: boolean; dir: "asc" | "desc" }) {
  if (!active) return <ArrowUpDown size={13} color="#9ca3af" />
  return dir === "asc" ? <ArrowUp size={13} color="#111827" /> : <ArrowDown size={13} color="#111827" />
}

const card: React.CSSProperties = {
  backgroundColor: "white",
  borderRadius: "12px",
  padding: "24px",
  border: "1px solid #e5e7eb",
}
const inputStyle: React.CSSProperties = {
  padding: "10px 14px",
  borderRadius: "8px",
  border: "1px solid #e5e7eb",
  fontSize: "14px",
  boxSizing: "border-box",
  outline: "none",
}
const thStyle: React.CSSProperties = {
  textAlign: "left",
  padding: "10px 12px",
  color: "#6b7280",
  fontWeight: "600",
}
const sortHeaderBtnStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  background: "none",
  border: "none",
  padding: 0,
  color: "#374151",
  fontWeight: "600",
  fontSize: "14px",
  cursor: "pointer",
}
const tdStyle: React.CSSProperties = { padding: "10px 12px" }
const btnPrimary: React.CSSProperties = {
  padding: "8px 16px",
  backgroundColor: "#111827",
  color: "white",
  border: "none",
  borderRadius: "8px",
  cursor: "pointer",
  fontWeight: "600",
  fontSize: "13px",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
}
const btnSecondary: React.CSSProperties = {
  ...btnPrimary,
  backgroundColor: "white",
  color: "#374151",
  border: "1px solid #e5e7eb",
}
const btnSmall: React.CSSProperties = {
  padding: "4px 10px",
  backgroundColor: "#f3f4f6",
  border: "none",
  borderRadius: "6px",
  cursor: "pointer",
  fontSize: "12px",
  fontWeight: "600",
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
}
