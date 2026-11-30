import { supabase } from "../supabaseClient"

const SETTINGS_KEY = "require_lab_access_code"
const CODE_LENGTH = 8
const CHARSET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
export const DEFAULT_BATCH_SIZE = 20

export interface ExamAccessCodeRow {
  id: string
  code: string
  max_uses: number
  section: string | null
  created_at: string
  redemption_count?: number
}

export type LabCodeUsageStatus = "active" | "completed"

export interface LabCodeUsageRow {
  redemption_id: string
  student_id: string
  student_name: string
  lrn: string
  school_year: string
  student_section: string | null
  student_type: string | null
  code: string
  code_id: string
  code_section: string | null
  used_at: string
  /** Active = redeemed code and assessment not yet submitted. */
  status: LabCodeUsageStatus
}

function randomCode(): string {
  let out = ""
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CHARSET[Math.floor(Math.random() * CHARSET.length)]
  }
  return out
}

function isMissingSectionColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const msg = (error.message || "").toLowerCase()
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    (msg.includes("section") && (msg.includes("column") || msg.includes("schema cache")))
  )
}

export function compareSections(
  a: string | null | undefined,
  b: string | null | undefined,
  direction: "asc" | "desc" = "asc"
): number {
  const normA = a?.trim() || ""
  const normB = b?.trim() || ""
  if (!normA && !normB) return 0
  if (!normA) return 1
  if (!normB) return -1
  return direction === "asc" ? normA.localeCompare(normB) : normB.localeCompare(normA)
}

export function getStudentSectionGroup(student: {
  section?: string | null
  student_type?: string | null
} | null): string | null {
  const sec = student?.section?.trim()
  if (sec) return sec
  const type = student?.student_type?.trim()
  if (type && type !== "Regular") return type
  return null
}

function checkStudentMatchesCodeSection(
  codeSection: string | null | undefined,
  student: { section?: string | null; student_type?: string | null } | null
): { ok: true } | { ok: false; message: string } {
  const target = codeSection?.trim()
  if (!target) return { ok: true }

  const targetLower = target.toLowerCase()
  const studentSection = student?.section?.trim() || ""
  const studentType = student?.student_type?.trim() || ""

  if (targetLower === "transferee" || targetLower === "balik skwela") {
    if (studentType.toLowerCase() === targetLower) return { ok: true }
    return {
      ok: false,
      message: `This batch code is only for ${target} students.`,
    }
  }

  if (studentSection.toLowerCase() === targetLower) {
    return { ok: true }
  }

  if (studentSection) {
    return {
      ok: false,
      message: `This batch code is for section ${target}. Your registered section is ${studentSection}.`,
    }
  }

  if (studentType && studentType !== "Regular") {
    return {
      ok: false,
      message: `This batch code is for section ${target} only. Ask your teacher for a ${studentType} or general batch code.`,
    }
  }

  return {
    ok: false,
    message: `This batch code is for section ${target} only.`,
  }
}

export async function isLabAccessCodeRequired(): Promise<boolean> {
  const { data, error } = await supabase
    .from("system_settings")
    .select("value")
    .eq("key", SETTINGS_KEY)
    .maybeSingle()

  if (error) {
    console.warn("Could not load lab access setting:", error.message)
    return false
  }
  return data?.value === "true"
}

export async function setLabAccessCodeRequired(required: boolean): Promise<string | null> {
  const { error } = await supabase
    .from("system_settings")
    .upsert({
      key: SETTINGS_KEY,
      value: required ? "true" : "false",
      updated_at: new Date().toISOString(),
    })

  return error?.message ?? null
}

export async function fetchLabCodeUsage(): Promise<LabCodeUsageRow[]> {
  let redemptions: Record<string, unknown>[] | null = null

  const primary = await supabase
    .from("exam_access_code_redemptions")
    .select(`
      id,
      used_at,
      student_id,
      code_id,
      students ( full_name, lrn, school_year, section, student_type ),
      exam_access_codes ( code, section )
    `)
    .order("used_at", { ascending: false })

  if (primary.error) {
    if (isMissingSectionColumnError(primary.error)) {
      const fallback = await supabase
        .from("exam_access_code_redemptions")
        .select(`
          id,
          used_at,
          student_id,
          code_id,
          students ( full_name, lrn, school_year, section, student_type ),
          exam_access_codes ( code )
        `)
        .order("used_at", { ascending: false })
      if (fallback.error) {
        console.warn("Could not load lab code usage:", fallback.error.message)
        return []
      }
      redemptions = (fallback.data ?? []) as unknown as Record<string, unknown>[]
    } else {
      console.warn("Could not load lab code usage:", primary.error.message)
      return []
    }
  } else {
    redemptions = (primary.data ?? []) as unknown as Record<string, unknown>[]
  }

  if (!redemptions.length) return []

  const studentIds = [...new Set(redemptions.map(r => r.student_id as string))]
  const { data: assessments } = await supabase
    .from("assessments")
    .select("student_id")
    .in("student_id", studentIds)

  const assessedStudentIds = new Set((assessments || []).map(a => a.student_id))

  return redemptions.map(row => {
    const student = row.students as {
      full_name?: string
      lrn?: string
      school_year?: string
      section?: string | null
      student_type?: string | null
    } | null
    const codeRow = row.exam_access_codes as { code?: string; section?: string | null } | null
    const studentId = row.student_id as string

    return {
      redemption_id: row.id as string,
      student_id: studentId,
      student_name: student?.full_name ?? "Unknown",
      lrn: student?.lrn ?? "—",
      school_year: student?.school_year ?? "—",
      student_section: student?.section ?? null,
      student_type: student?.student_type ?? null,
      code: codeRow?.code ?? "—",
      code_id: row.code_id as string,
      code_section: codeRow?.section ?? null,
      used_at: row.used_at as string,
      status: assessedStudentIds.has(studentId) ? "completed" : "active",
    }
  })
}

export async function fetchExamAccessCodes(): Promise<{
  codes: ExamAccessCodeRow[]
  sectionSchemaMissing: boolean
}> {
  let codes: { id: string; code: string; max_uses: number; section?: string | null; created_at: string }[] = []
  let sectionSchemaMissing = false

  const primary = await supabase
    .from("exam_access_codes")
    .select("id, code, max_uses, section, created_at")
    .order("created_at", { ascending: false })

  if (primary.error) {
    if (isMissingSectionColumnError(primary.error)) {
      sectionSchemaMissing = true
      const fallback = await supabase
        .from("exam_access_codes")
        .select("id, code, max_uses, created_at")
        .order("created_at", { ascending: false })
      if (fallback.error) {
        console.warn("Could not load exam access codes:", fallback.error.message)
        return { codes: [], sectionSchemaMissing }
      }
      codes = fallback.data ?? []
    } else {
      console.warn("Could not load exam access codes:", primary.error.message)
      return { codes: [], sectionSchemaMissing: false }
    }
  } else {
    codes = primary.data ?? []
  }

  const { data: redemptions } = await supabase
    .from("exam_access_code_redemptions")
    .select("code_id")

  const countByCode = new Map<string, number>()
  for (const r of redemptions || []) {
    countByCode.set(r.code_id, (countByCode.get(r.code_id) || 0) + 1)
  }

  return {
    codes: codes.map(row => ({
      id: row.id,
      code: row.code,
      max_uses: row.max_uses,
      section: row.section ?? null,
      created_at: row.created_at,
      redemption_count: countByCode.get(row.id) || 0,
    })),
    sectionSchemaMissing,
  }
}

export async function generateBatchCode(
  maxUses: number = DEFAULT_BATCH_SIZE,
  section: string | null = null
): Promise<{ code: string; section: string | null } | { error: string }> {
  const size = Math.max(1, Math.min(100, Math.floor(maxUses)))
  const normalizedSection = section?.trim() ? section.trim() : null

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode()
    const payload = normalizedSection
      ? { code, max_uses: size, section: normalizedSection }
      : { code, max_uses: size }

    const { error } = await supabase.from("exam_access_codes").insert(payload)

    if (!error) return { code, section: normalizedSection }

    if (isMissingSectionColumnError(error)) {
      return {
        error:
          "Run supabase/exam_access_codes_section_migration.sql in your Supabase SQL editor to enable per-section batch codes.",
      }
    }

    if (error.code === "23505" && error.message.includes("exam_access_codes_code")) {
      continue
    }
    return { error: error.message }
  }
  return { error: "Could not generate a unique code. Please try again." }
}

export async function revokeBatchCode(codeId: string): Promise<string | null> {
  const { error } = await supabase.from("exam_access_codes").delete().eq("id", codeId)
  return error?.message ?? null
}

export async function studentHasUnusedBatchSlot(studentId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from("exam_access_code_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)

  if (error) return false
  return (count || 0) === 0
}

const verifiedStorageKey = (studentId: string) => `lab_code_verified_${studentId}`

export function getVerifiedLabCodeLocally(studentId: string): string {
  const saved = sessionStorage.getItem(verifiedStorageKey(studentId))
  if (!saved || saved === "1") return ""
  return saved
}

export function isLabCodeVerifiedLocally(studentId: string): boolean {
  return !!sessionStorage.getItem(verifiedStorageKey(studentId))
}

export function setLabCodeVerifiedLocally(studentId: string, code?: string): void {
  const trimmed = code?.trim().toUpperCase()
  sessionStorage.setItem(verifiedStorageKey(studentId), trimmed || "1")
}

export function clearLabCodeVerifiedLocally(studentId: string): void {
  sessionStorage.removeItem(verifiedStorageKey(studentId))
}

async function fetchCodeRowByCode(
  code: string
): Promise<{ row: { id: string; max_uses: number; section: string | null } | null; error: string | null }> {
  const primary = await supabase
    .from("exam_access_codes")
    .select("id, max_uses, section")
    .eq("code", code)
    .maybeSingle()

  if (!primary.error) {
    return {
      row: primary.data
        ? { id: primary.data.id, max_uses: primary.data.max_uses, section: primary.data.section ?? null }
        : null,
      error: null,
    }
  }

  if (isMissingSectionColumnError(primary.error)) {
    const fallback = await supabase
      .from("exam_access_codes")
      .select("id, max_uses")
      .eq("code", code)
      .maybeSingle()
    if (fallback.error) return { row: null, error: fallback.error.message }
    return {
      row: fallback.data ? { id: fallback.data.id, max_uses: fallback.data.max_uses, section: null } : null,
      error: null,
    }
  }

  return { row: null, error: primary.error.message }
}

export async function validateLabCodeForStudent(
  studentId: string,
  rawCode: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const code = rawCode.trim().toUpperCase()
  if (!code) {
    return { ok: false, message: "Please enter your laboratory access code." }
  }

  const { row: codeRow, error } = await fetchCodeRowByCode(code)

  if (error) {
    return { ok: false, message: "Could not verify the code. Please try again." }
  }
  if (!codeRow) {
    return { ok: false, message: "Invalid access code. Ask your teacher for the batch code issued for your section." }
  }

  if (codeRow.section) {
    const { data: studentRow, error: studentError } = await supabase
      .from("students")
      .select("section, student_type")
      .eq("id", studentId)
      .maybeSingle()

    if (studentError) {
      return { ok: false, message: "Could not verify your section for this code. Please try again." }
    }

    const sectionCheck = checkStudentMatchesCodeSection(codeRow.section, studentRow)
    if (!sectionCheck.ok) {
      return sectionCheck
    }
  }

  const { data: existing } = await supabase
    .from("exam_access_code_redemptions")
    .select("id")
    .eq("code_id", codeRow.id)
    .eq("student_id", studentId)
    .maybeSingle()

  if (existing) {
    return { ok: true }
  }

  const { count: useCount, error: countError } = await supabase
    .from("exam_access_code_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("code_id", codeRow.id)

  if (countError) {
    return { ok: false, message: "Could not verify the code. Please try again." }
  }

  if ((useCount || 0) >= codeRow.max_uses) {
    return { ok: false, message: "This batch code has reached its student limit. Ask your teacher for a new code." }
  }

  return { ok: true }
}

export async function redeemLabCodeForStudent(
  studentId: string,
  rawCode: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  const code = rawCode.trim().toUpperCase()
  const check = await validateLabCodeForStudent(studentId, code)
  if (!check.ok) return check

  const { row: codeRow } = await fetchCodeRowByCode(code)

  if (!codeRow) {
    return { ok: false, message: "Invalid access code." }
  }

  const { data: existing } = await supabase
    .from("exam_access_code_redemptions")
    .select("id")
    .eq("code_id", codeRow.id)
    .eq("student_id", studentId)
    .maybeSingle()

  if (existing) {
    clearLabCodeVerifiedLocally(studentId)
    return { ok: true }
  }

  const { count: useCount } = await supabase
    .from("exam_access_code_redemptions")
    .select("id", { count: "exact", head: true })
    .eq("code_id", codeRow.id)

  if ((useCount || 0) >= codeRow.max_uses) {
    return { ok: false, message: "This batch code has reached its student limit." }
  }

  const { error } = await supabase.from("exam_access_code_redemptions").insert({
    code_id: codeRow.id,
    student_id: studentId,
    used_at: new Date().toISOString(),
  })

  if (error) {
    if (error.code === "23505") {
      clearLabCodeVerifiedLocally(studentId)
      return { ok: true }
    }
    return { ok: false, message: "Could not activate the code. Please try again." }
  }

  clearLabCodeVerifiedLocally(studentId)
  return { ok: true }
}
