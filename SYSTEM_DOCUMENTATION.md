# TECHNO-VOC System Documentation — Codebase, Functions, Features & Processes

> **System Name:** TECHNO-VOC — Technical-Vocational Education (TVE) Strand Assessment and Placement System  
> **Institution:** Northern Antique Vocational School (NAVS)  
> **Generated from workspace scan:** `c:\Users\Rejohn James\Downloads\techno_voc-main`

---

## 1. System Overview & Tech Stack

TECHNO-VOC is a web-based vocational strand assessment, recommendation, and batch placement platform built for **Northern Antique Vocational School (NAVS)**. It evaluates incoming/enrolled students across **11 Technical-Vocational Education (TVE) tracks** and automates fair, capacity-aware course placement per school year.

### Technology Stack
| Layer | Technology / Package | Source |
| :--- | :--- | :--- |
| **Frontend Framework** | React `^19.2.0`, TypeScript `~5.9.3` | `package.json` |
| **Routing** | `react-router-dom` `^7.13.1` (`BrowserRouter`) | `src/App.tsx` |
| **Build Tool & Compiler** | Vite `^7.3.1`, `babel-plugin-react-compiler` `^1.0.0` | `vite.config.ts` |
| **Icons** | `lucide-react` `^1.6.0` | `package.json` |
| **Backend / Database** | Supabase (`@supabase/supabase-js` `^2.99.1`) | `src/supabaseClient.ts` |
| **Serverless / Hosting** | Netlify (`netlify.toml`, `@netlify/functions` `^5.1.5`) & Vercel (`vercel.json`) SPA rewrites | `netlify.toml`, `vercel.json`, `public/_redirects` |
| **SMS Gateway Proxy** | Semaphore API v4 (`netlify/functions/send-sms.ts` & Vite dev proxy `/api/semaphore/messages`) | `netlify/functions/send-sms.ts`, `vite.config.ts` |

### Environment & NPM Scripts (`package.json`)
- `npm run dev` — Starts Vite development server (`vite`).
- `npm run build` — Type-checks (`tsc -b`) and builds production bundle (`vite build`).
- `npm run lint` — Runs ESLint (`eslint .`).
- `npm run preview` — Previews production build (`vite preview`).
- `npm run seed:questions` — Runs `node scripts/generate-question-seed.mjs` to regenerate `supabase/seed_navs_questions.sql`.
- **Required Env Vars (`src/supabaseClient.ts`):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

---

## 2. Repository Structure & File Map

### Entry, Routing & Config
- `index.html` — HTML shell (`TECHNO-VOC Assessment for TVE Strands`).
- `src/main.tsx` — Mounts `<App />` inside `<StrictMode>`.
- `src/App.tsx` — Defines routes and role guards (`RequireStudent`, `RequireAdmin`):
  - `/` → `LoginPage` (redirects to `/student` if student session exists)
  - `/admin` → `AdminLoginPage` (redirects to `/admin/dashboard` if admin session exists)
  - `/student` → `StudentDashboard` (protected by `RequireStudent`)
  - `/admin/dashboard` → `AdminDashboard` (protected by `RequireAdmin`)
  - `*` → Redirects to `/`
- `src/supabaseClient.ts` — Initializes and exports `supabase` client.
- `src/types/session.ts` — Defines `UserSession` union (`admin` or `student`).
- `src/index.css` & `src/App.css` — Global styles, responsive breakpoints (`@media (max-width: 768px)`), skeleton pulse animation, and manual placement radio styles.

### Pages (`src/pages/`)
| File | Role | Purpose |
| :--- | :--- | :--- |
| `LoginPage.tsx` | Student | LRN-only login and student registration (Full Name, LRN, School Year, Student Type, Section). |
| `AdminLoginPage.tsx` | Admin | Admin sign-in verified against `admins` table (`admin_name`, `password`). |
| `StudentDashboard.tsx` | Student | Orchestrates student flow across 4 stages: `preferences` → `intro` → `assessment` → `results`. |
| `CoursePreferenceSelection.tsx` | Student | Lets students select and rank exactly **3 preferred courses** (1st, 2nd, 3rd choice). |
| `Assessmentintro.tsx` | Student | Displays exam rules, randomizer/fairness info, preferred courses, and optional lab batch code verification. |
| `AssessmentQuestion.tsx` | Student | Renders paginated exam (10 questions per section), 60-minute timer, skip tracker (max 5), and sticky progress sidebar. |
| `StudentResults.tsx` | Student | Shows total score, preferred course scores, placement status (pending/assigned/waitlist), and Top 3 recommendations. |
| `AdminDashboard.tsx` | Admin | Admin shell with global school-year filter, auto-seeding of the 11 NAVS courses, and 5 navigation tabs. |
| `OverviewTab.tsx` | Admin | Live KPI cards (Total Students, Not Yet Assessed + lab code breakdown, Available Slots, Students Assessed, Qualified, On Waitlist). |
| `CoursesTab.tsx` | Admin | Lists courses, question pool readiness (`X / 20`), capacity, Add/Delete course, and opens `CourseQuestionsModal`. |
| `CourseQuestionsModal.tsx` | Admin | CRUD for a course's 20-question bank (pre-skilled & aptitude) with pagination and Delete All. |
| `EditQuestionModal.tsx` | Admin | Edits an existing question's text, course, type, options A–D, and correct answer. |
| `ResultsTab.tsx` | Admin | Hosts `PlacementPanel` plus searchable/filterable/sortable/paginated student table and CSV export. |
| `StudentDetailModal.tsx` | Admin | Displays a student's placement status, `AssignCoursePanel` (if waitlisted), preferred scores, full score breakdown, and printable breakdown report. |
| `ReportsTab.tsx` | Admin | Course slot utilization summary, per-track final enrolled rosters, CSV exports, and **Students by Section** analytics view with `ManageSectionsModal`. |
| `SettingsTab.tsx` | Admin | Toggles laboratory access code requirement, generates/revokes section-specific or general batch codes, and monitors live lab code redemptions. |
| `CourseStudentsModal.tsx` | Legacy/Unused | Modal showing per-track rankings (`included`, `capacity_waitlist`, `waitlist`, `rejected`) and CSV export; not currently mounted by `CoursesTab` or `ReportsTab`. |
| `printResults.ts` | Legacy/Unused | Standalone printable results helper (`printStudentResults`); `StudentDetailModal.tsx` currently uses its own `printScoreBreakdown` HTML generator. |

### Shared Components (`src/components/`)
| Component | Purpose |
| :--- | :--- |
| `AssessmentCompleteModal.tsx` | Animated confetti modal shown immediately after exam submission before viewing results. |
| `AssignCoursePanel.tsx` | Radio-choice panel inside `StudentDetailModal` for manually placing waitlisted students into open non-preferred courses. |
| `ConfirmDialog.tsx` | Reusable accessible confirmation modal (`danger`, `warning`, `info`, `export`, `assign` variants; `Escape` key support). |
| `ManageSectionsModal.tsx` | Add, rename (cascades to `students.section`), and delete student sections in the `sections` table. |
| `Pagination.tsx` | Reusable pagination bar with page numbers, ellipsis, Prev/Next, and configurable rows-per-page selector. |
| `PlacementPanel.tsx` | Admin control panel in `ResultsTab` to **Run Placement**, **Release Results** / **Hide Results**, and view cohort placement counts. |
| `Skeleton.tsx` | Loading skeleton primitives (`Skeleton`, `SkeletonCircle`, `SkeletonLine`, `SkeletonStatCard`, `SkeletonStatCardHorizontal`, `SkeletonTableRows`, `SkeletonCourseCards`, `SkeletonResultsPage`, `SkeletonStudentDetail`). |

### Utilities (`src/utils/`)
| Module | Purpose |
| :--- | :--- |
| `courseIcons.tsx` | Maps course names via keyword matching to `lucide-react` icons (`CourseIcon`, `getCourseIconConfig`). |
| `examAccessCode.ts` | Lab access code toggle, 8-char batch code generation (`ABCDEFGHJKMNPQRSTUVWXYZ23456789`), section validation, redemption, local session verification cache, and live usage fetching. |
| `examQuestions.ts` | Pool constants (`20` per track, `10` drawn per exam), crypto-backed Fisher–Yates `shuffleRandom`, and `selectExamQuestions`. |
| `pagination.ts` | Pure pagination helpers (`getPaginationMeta`, `paginateItems`). |
| `placement.ts` | Batch placement engine (`computeBatchPlacement` deferred acceptance, `runPlacement`), paginated Supabase fetcher (`fetchAllRows`), school-year enrollment counts, and per-year result release flags. |
| `schoolYear.ts` | Dynamic school year helpers (assumes school year starts in June; `getStartYear`, `getSchoolYearFromDate`, `generateSchoolYears`). |
| `studentProfile.ts` | Default section list (`STUDENT_SECTIONS`), `STUDENT_TYPES` (`Regular`, `Transferee`, `Balik Skwela`), badge styles, and `fetchSections`. |
| `studentRecommendations.ts` | `computeTop3Recommendations` (Case A vs Case B with FNV-1a tie-breaking), `getManualPlacementOptions`, and `assignPlacementCourse`. |
| `trackRanking.ts` | Passing threshold constants (`PASSING_SCORE = 6`, `QUESTIONS_PER_TRACK = 10`), status labels/styles, percentile helper, and legacy per-track ranking (`computeTrackRankings`, `recomputeTrackRankings`). |
| `userSession.ts` | Persists and validates `UserSession` across `localStorage` and `sessionStorage`. |

### Serverless Functions, Scripts & SQL (`netlify/`, `scripts/`, `supabase/`)
- `netlify/functions/send-sms.ts` — POST handler forwarding `{ apikey, number, message, sendername }` to `https://api.semaphore.co/api/v4/messages`. (Currently not called by any active UI tab in `src/pages/`.)
- `scripts/navsQuestionBank.mjs` — Hardcoded seed bank of **220 questions** (11 courses × 20 questions: 10 `pre-skilled` + 10 `aptitude`).
- `scripts/generate-question-seed.mjs` — Converts `navsQuestionBank.mjs` into `supabase/seed_navs_questions.sql` using PostgreSQL dollar-quoting.
- `supabase/*.sql` — Schema migrations and seed scripts (detailed in Section 3).

> **Note on nested directory:** The workspace also contains an untracked nested folder `techno_voc-main/techno_voc-main/` holding an older snapshot of the codebase (including older `RankingsTab.tsx` and `SMSTab.tsx`). The active application runs from the root `src/` directory.

---

## 3. Database Schema & Migrations (`supabase/`)

Based on the SQL files in `supabase/` and all Supabase queries in `src/`, the system uses the following PostgreSQL tables in Supabase:

1. **`students`**
   - Columns used: `id` (uuid), `full_name` (text), `lrn` (text), `school_year` (text), `student_type` (text, default `'Regular'`), `section` (text, nullable), `phone_number` (text), `created_at` (timestamptz).
   - Migration: `supabase/student_section_type.sql` adds `student_type` and `section`.
2. **`admins`**
   - Columns used: `admin_name` (text), `password` (text).
3. **`courses`**
   - Columns used: `id` (uuid), `course_name` (text), `capacity` (int, default `50`).
   - Migration: `supabase/course_capacity_50.sql` sets default capacity to `50` and updates existing rows to `50`.
   - Default 11 NAVS tracks (auto-seeded by `AdminDashboard.tsx` if missing):
     `Automotive`, `Agriculture`, `Beauty Care`, `Carpentry`, `Dressmaking`, `Drafting`, `Electricity`, `Electronics`, `Food Tech`, `ICT`, `SMAW`.
4. **`questions`**
   - Columns used: `id` (bigint/int), `course_id` (uuid FK → `courses`), `question_text` (text), `type` (`'pre-skilled'` | `'aptitude'`), `option_a`, `option_b`, `option_c`, `option_d` (text), `correct_answer` (`'Option A'` | `'Option B'` | `'Option C'` | `'Option D'`).
   - Seed: `supabase/seed_navs_questions.sql` (220 questions across 11 tracks).
5. **`student_course_preferences`** (`supabase/student_course_preferences.sql`)
   - Columns: `id` (uuid), `student_id` (uuid FK → `students` on delete cascade), `course_id` (uuid FK → `courses` on delete cascade), `preference_order` (smallint `1..3`), `created_at`.
   - Unique constraints: `(student_id, preference_order)` and `(student_id, course_id)`.
6. **`assessments`**
   - Columns used: `id` (uuid), `student_id` (uuid FK → `students`), `course_id` (uuid FK → `courses`), `score` (int), `total_items` (int), `passed` (boolean), `taken_at` (timestamptz).
   - Stores **one row per course per student** upon exam submission (e.g., 11 rows per student).
7. **`rankings`** (`supabase/placement_process.sql`, `supabase/placement_waitlist.sql`)
   - Columns used: `id` (uuid), `student_id` (uuid), `course_id` (uuid, **nullable** for waitlisted students), `score` (int), `rank` (int), `status` (text: `'included'`, `'waitlist'`, etc.), `placement_type` (`'auto'` | `'manual'`, default `'auto'`), `assigned_by` (text), `assigned_at` (timestamptz).
8. **`system_settings`** (`supabase/exam_access_codes.sql`, `supabase/placement_process.sql`)
   - Key-value store (`key` text PK, `value` text, `updated_at` timestamptz).
   - Keys used:
     - `require_lab_access_code`: `'true'` | `'false'`
     - `placement_released:<schoolYear>`: `'true'` | `'false'`
     - `placement_last_run:<schoolYear>`: ISO timestamp of last `runPlacement`
9. **`exam_access_codes`** (`supabase/exam_access_codes.sql`, `_batch_migration.sql`, `_section_migration.sql`)
   - Columns: `id` (uuid), `code` (text unique), `max_uses` (int, default `20`), `section` (text nullable — holds a section name, `'Transferee'`, `'Balik Skwela'`, or `null` for general), `created_at` (timestamptz).
10. **`exam_access_code_redemptions`** (`supabase/exam_access_codes.sql`)
    - Columns: `id` (uuid), `code_id` (uuid FK → `exam_access_codes` on delete cascade), `student_id` (uuid FK → `students` on delete cascade), `used_at` (timestamptz).
    - Unique constraint: `(code_id, student_id)`.
11. **`sections`** (`supabase/sections.sql`)
    - Columns: `id` (uuid), `name` (text unique), `created_at` (timestamptz).
    - Default seeded sections: `Amity`, `Courtesy`, `Dharma`, `Faith`, `Honesty`, `Integrity`, `Joy`, `Kindness`, `Loyalty`, `Obedience`.

> **Security Note:** Row Level Security (RLS) policies in the SQL migrations are configured as permissive (`using (true) with check (true)`), and admin authentication checks plaintext `admin_name` and `password` directly against the `admins` table.

---

## 4. Core Features by User Role

### A. Student Portal (`/`, `/student`)
1. **LRN Authentication & Registration (`LoginPage.tsx`):**
   - **Login:** Passwordless login using 1–12 digit numeric Learner Reference Number (LRN).
   - **Sign Up:** Captures Full Name (letters/punctuation regex validated), numeric LRN (max 12 digits, uniqueness checked), current School Year (locked to `getSchoolYearFromDate()`), Student Type (`Regular`, `Transferee`, `Balik Skwela`), and Section (required only for `Regular` students, dynamically loaded from `sections` table).
2. **Course Preference Ranking (`CoursePreferenceSelection.tsx`):**
   - Before taking the exam, students pick and order **exactly 3 preferred TVE courses** (1st, 2nd, 3rd choice) with reorder (`↑`) and remove controls.
   - Saved both to `localStorage` and `student_course_preferences` in Supabase.
3. **Assessment Orientation & Lab Gate (`Assessmentintro.tsx`):**
   - Displays total exam length (`courses.length * 10` items), passing threshold (`6/10` per track), randomizer notice, 60-minute limit, and skip limit (`5`).
   - Allows changing preferred courses before starting.
   - When `require_lab_access_code` is enabled in `system_settings`, requires verifying an active laboratory batch code matching the student's section/type (or general code) before enabling **Start Assessment**.
4. **Interactive Assessment Engine (`AssessmentQuestion.tsx`, `StudentDashboard.tsx`):**
   - **Randomized Exam Assembly:** Draws **10 random questions** from each course's **20-question pool** (`selectExamQuestions`) using crypto randomness (`shuffleRandom`), then shuffles the combined question order and shuffles A–D options per question (`shuffledOptions`) to prevent cheating.
   - **Blind Sections:** Displays generic labels (`Section 1`, `Section 2`, ...) grouped in pages of 10 questions so course names remain hidden during the test.
   - **Countdown Timer:** 60-minute timer (`ASSESSMENT_DURATION_MS = 3,600,000 ms`) with low-time warning under 5 minutes and automatic submission upon expiration.
   - **Skip Tracking:** Up to **5 skips** (`MAX_SKIPS = 5`); skipped questions are highlighted in orange in a quick-jump sidebar panel and can be answered later (answering unskips them).
   - **Resilience:** Debounced auto-save (`800ms`) writes slim question metadata, answers, skips, current index, and `assessmentEndTime` to `localStorage` (`assessment_state_<studentId>`), hydrating full question text from DB on reload. Unload warning (`beforeunload`) prevents accidental tab closure once progress starts.
   - **Strict Completion on Manual Submit:** Requires 100% of questions answered before manual submission; auto-submit on timeout scores unanswered/skipped items as incorrect.
5. **Results & Recommendations (`StudentResults.tsx`, `AssessmentCompleteModal.tsx`):**
   - Shows overall total score, individual scores for all 3 preferred courses (`Passed`/`Failed`), and Top 3 recommendations.
   - **Gated Placement Display:** Final placement remains `"Course placement pending"` until the admin releases results for the student's school year (`placement_released:<schoolYear>`). Once released, displays either the assigned course or `"On placement waitlist"`.

### B. Admin Portal (`/admin`, `/admin/dashboard`)
1. **Global School-Year Context (`AdminDashboard.tsx`):**
   - Header dropdown defaults to current school year (`getSchoolYearFromDate()`) and supports switching to any historical/buffered year (`generateSchoolYears(2023, 1)`) or `"All School Years"`.
   - Automatically inserts any missing NAVS default courses (`capacity: 50`) on load.
2. **Dashboard Overview (`OverviewTab.tsx`):**
   - Displays Total Students, Not Yet Assessed (with breakdown of students who already redeemed a lab code vs. need one when lab codes are enabled), Available Slots vs. Total Capacity, Students Assessed, Qualified (Enrolled), and On Waitlist.
3. **Course & Question Bank Management (`CoursesTab.tsx`, `CourseQuestionsModal.tsx`, `EditQuestionModal.tsx`):**
   - Create courses with custom slot capacities; delete courses (blocked if `assessments` already exist for the course).
   - Monitor each track's question pool readiness (`Pool ready` at `20/20` vs `Needs questions` below `20`).
   - Add, edit, delete individual questions or bulk-delete all questions for a track (`pre-skilled` or `aptitude`, options A–D, correct answer). Pool cap enforced at `20` questions per track in `CourseQuestionsModal`.
4. **Batch Placement & Student Records (`ResultsTab.tsx`, `PlacementPanel.tsx`, `StudentDetailModal.tsx`, `AssignCoursePanel.tsx`):**
   - **Batch Placement Panel (`PlacementPanel.tsx`):** Live cohort breakdown (Not yet assessed, Pending placement, Placed automatically, Placed manually, Waitlist), **Run Placement** button (disabled once results are released), and **Release Results / Hide Results** toggle.
   - **Student Table (`ResultsTab.tsx`):** Search by name/LRN/section/type; filter by Student Type, Section, Track (`all`, specific course, or `unassigned`), and School Year; sort by newest/oldest, name, section, or track; paginate; export filtered list to CSV; delete student (cascades across redemptions, preferences, rankings, assessments, and student record).
   - **Student Detail & Manual Placement (`StudentDetailModal.tsx`, `AssignCoursePanel.tsx`):** Inspect preferred course scores and full 11-track breakdown, print formatted score breakdown (`printScoreBreakdown`), and manually assign waitlisted students to open non-preferred courses.
5. **Reports & Section Analytics (`ReportsTab.tsx`, `ManageSectionsModal.tsx`):**
   - **Course Slots & Final Rosters:** Shows per-course capacity, enrolled count, available slots, Open/Full status, modal student roster (`View students`), and CSV export for a single track or all tracks.
   - **Students by Section Subpage:** Filters by section or student type (`Transferee`, `Balik Skwela`), filters by specific track or best overall track, highlights **Top Scorer(s)** per track/section, sorts by score/section/name, exports section reports to CSV, and opens `ManageSectionsModal` to Add/Edit/Delete sections.
6. **Laboratory Access Code Settings (`SettingsTab.tsx`):**
   - Enable/disable `require_lab_access_code`.
   - Generate 8-character batch codes (`1–100` uses per code, `1–20` codes at once, or `1–10` per section across all sections) scoped to a specific section, `Transferee`, `Balik Skwela`, or `General` (any section).
   - Copy/revoke codes, filter/sort codes, and monitor live student redemptions (`In lab` = redeemed but not yet submitted; `Submitted` = assessment recorded).

---

## 5. End-to-End System Processes & Algorithms

### Process 1: Student Assessment Lifecycle
```text
[Login / Sign Up (LRN)]
        │
        ▼ (No assessment rows in DB)
[Select 3 Preferred Courses] ──► saved to student_course_preferences + localStorage
        │
        ▼
[Assessment Intro]
  ├─ If require_lab_access_code = true: validate code & section match
  └─ Click Start ──► redeemLabCodeForStudent() inserts exam_access_code_redemptions
        │
        ▼
[Exam Generation (selectExamQuestions)]
  ├─ Verify every course has >= 20 questions in bank
  ├─ Randomly draw 10 questions per course (110 total for 11 tracks)
  ├─ Shuffle all questions globally & shuffle Options A-D per question
  └─ Set 60-min deadline (assessmentEndTime), persist slim state to localStorage
        │
        ▼
[Taking Exam (10 questions/section, max 5 skips)]
        │
        ▼ (Manual submit when all answered OR auto-submit on timeout)
[Score & Persist]
  ├─ Group questions by course_id, tally correct answers
  ├─ Mark passed = (score >= 6)
  ├─ Insert 1 row per course into `assessments`
  └─ Clear localStorage exam state ──► Show AssessmentCompleteModal ──► StudentResults
```

### Process 2: Top-3 Recommendation Algorithm (`computeTop3Recommendations` in `src/utils/studentRecommendations.ts`)
1. Check if the student passed (`score >= 6`) **all 3** of their preferred courses:
   - **Case A (All 3 preferred passed):** Top 3 recommendations = those 3 preferred courses in their original choice order (`1st choice`, `2nd choice`, `3rd choice`).
   - **Case B (Fewer than 3 preferred passed):** Top 3 recommendations = the **3 highest-scoring courses** across the rest of the exam, **excluding** the 3 preferred choices.
2. **Fair Tie-Breaking (`fairScoreSort`):** Equal scores are deterministically ordered using a 32-bit FNV-1a hash of `studentId + courseId` so no course receives an alphabetical/positional bias across students while remaining consistent for any individual student.

### Process 3: Batch Placement Algorithm (`computeBatchPlacement` & `runPlacement` in `src/utils/placement.ts`)
Unlike older submit-time placement, placement is executed **in batch** by an admin after the exam period for a specific school year so submission timing provides **zero advantage**:

1. **Preserve Manual Placements:**
   - Existing `rankings` rows in that school year with `status === 'included'` and `placement_type === 'manual'` are kept untouched.
   - Their occupied seats are subtracted from each course's `capacity` to compute `slotsByCourse`.
2. **Build Applicant Pool:**
   - All other assessed students in the school year are collected (read via paginated `fetchAllRows` in 1,000-row pages to bypass Supabase's default row limit).
   - Each applicant's `passedPreferredIds` lists their preferred courses where `score >= 6`, in choice order (1st → 2nd → 3rd).
   - Applicants with `passedPreferredIds.length === 0` go straight to `waitlisted`.
3. **Student-Proposing Deferred Acceptance (Gale–Shapley variant):**
   - Each free applicant proposes to their next unattempted course in `passedPreferredIds`.
   - Within each course, applicants are compared by `compareInCourse`:
     1. **Course score** (descending)
     2. **Overall exam percentage** across all courses (descending)
     3. **Preference order** for that course (`0 = 1st`, `1 = 2nd`, `2 = 3rd`, ascending)
     *(Submission timestamp is intentionally excluded.)*
   - If holders exceed `capacity`, the cutoff student at `sorted[capacity - 1]` is found. Everyone strictly or equally ranked at or above the cutoff (`compareInCourse(a, cutoff, courseId) <= 0`) is kept (admitting exact ties at the last seat and incrementing `tieOverflow`); displaced students become `free` again to try their next preferred choice, or move to `waitlisted` if they run out of passed choices.
4. **Persist & Release:**
   - Deletes all prior non-manual `rankings` rows for that school year and inserts `'included'` (`placement_type: 'auto'`) and `'waitlist'` (`course_id: null`) rows in chunks of 100.
   - Updates `placement_last_run:<schoolYear>` in `system_settings`.
   - Students only see their final placement once the admin clicks **Release Results** (`placement_released:<schoolYear> = 'true'`).

### Process 4: Manual Placement of Waitlisted Students (`getManualPlacementOptions` & `assignPlacementCourse`)
1. In `StudentDetailModal`, `getManualPlacementOptions` filters out the student's 3 preferred courses, keeps only courses with `slotsLeft > 0` in that school year, sorts by score descending (with FNV-1a tie-break), and returns up to **3 options**.
2. In `AssignCoursePanel`, the admin selects a course and confirms.
3. `assignPlacementCourse` re-checks real-time school-year capacity, deletes any existing `rankings` row for that student, and inserts a new row with `status: 'included'`, `placement_type: 'manual'`, `assigned_by: adminName`, and `assigned_at`.

### Process 5: Legacy Per-Track Ranking (`src/utils/trackRanking.ts`)
- `computeTrackRankings` and `recomputeTrackRankings` implement an older per-track ranking model (`included`, `capacity_waitlist`, top 3 failed → `waitlist`, remaining failed → `rejected`) with submission time as tiebreaker #3.
- Note: Active placement in `ResultsTab` / `PlacementPanel` uses `src/utils/placement.ts` (`runPlacement`), while `trackRanking.ts` remains used for shared constants (`QUESTIONS_PER_TRACK = 10`, `PASSING_SCORE = 6`), `isPassingScore`, and status badge helpers.

---

## 6. Function & Module Reference

### `src/utils/placement.ts`
- `computeBatchPlacement(applicants, slotsByCourse)` → Executes deferred acceptance; returns `{ placed, waitlisted, tieOverflow }`.
- `isInSchoolYear(studentYear, schoolYear)` → Compares start years via `getStartYear`.
- `fetchAllRows<T>(table, columns)` → Paginated Supabase select (`PAGE_SIZE = 1000`).
- `fetchEnrolledCountsForSchoolYear(schoolYear)` → Counts `status === 'included'` rankings per `course_id` for a school year.
- `isPlacementReleased(schoolYear)` / `setPlacementReleased(schoolYear, released)` / `getLastPlacementRun(schoolYear)` → Reads/writes `system_settings` keys.
- `fetchPlacementSummary(schoolYear)` → Returns `{ totalStudents, notAssessed, pending, autoPlaced, manuallyPlaced, waitlisted, released, lastRun }`.
- `runPlacement(schoolYear, adminName)` → Loads cohort data, runs `computeBatchPlacement`, replaces non-manual `rankings` rows, and records `lastRun`.

### `src/utils/studentRecommendations.ts`
- `getChoiceLabel(preferenceIndex)` → Maps `0, 1, 2` to `"1st choice"`, `"2nd choice"`, `"3rd choice"`.
- `computeTop3Recommendations(allScores, preferredCourseIds, tieSeed)` → Computes Case A or Case B Top 3 recommendations.
- `getManualPlacementOptions(allScores, preferredCourseIds, tieSeed, slotsLeftByCourse)` → Returns up to 3 open non-preferred course IDs sorted by score.
- `assignPlacementCourse(studentId, courseId, schoolYear, adminName)` → Assigns a waitlisted student manually after verifying capacity.

### `src/utils/examQuestions.ts`
- Constants: `QUESTION_POOL_SIZE_PER_TRACK = 20`, `QUESTIONS_DRAWN_PER_TRACK = 10`.
- `countQuestionsByCourse(allQuestions)` → Maps `course_id` → question count.
- `countExamQuestions(trackCount, questionsPerTrack)` → Returns total items (`trackCount * 10`).
- `isBankReady(count)` / `isPoolFull(count)` / `poolSlotsRemaining(count)` → Pool status helpers against `20`.
- `shuffleRandom(array)` → Fisher–Yates shuffle using `crypto.getRandomValues` when available.
- `selectExamQuestions(allQuestions, courseIds, getCourseName, shuffle, questionsPerTrack, poolSize)` → Validates pools and draws & shuffles exam questions.

### `src/utils/examAccessCode.ts`
- Constant: `DEFAULT_BATCH_SIZE = 20`.
- `compareSections(a, b, direction)` → Null-last section comparator.
- `getStudentSectionGroup(student)` → Returns trimmed `section`, or `student_type` if not `"Regular"`.
- `isLabAccessCodeRequired()` / `setLabAccessCodeRequired(required)` → Toggles `require_lab_access_code` in `system_settings`.
- `fetchLabCodeUsage()` → Fetches redemptions joined with `students` and `exam_access_codes`, computing `"active"` vs `"completed"` status.
- `fetchExamAccessCodes()` → Fetches batch codes + redemption counts (with fallback if `section` column is missing).
- `generateBatchCode(maxUses, section)` → Generates unique 8-char alphanumeric code (`max_uses` clamped `1..100`).
- `revokeBatchCode(codeId)` → Deletes a code from `exam_access_codes`.
- `studentHasUnusedBatchSlot(studentId)` → Checks if student has 0 redemptions.
- `getVerifiedLabCodeLocally` / `isLabCodeVerifiedLocally` / `setLabCodeVerifiedLocally` / `clearLabCodeVerifiedLocally` → `sessionStorage` helpers (`lab_code_verified_<studentId>`).
- `validateLabCodeForStudent(studentId, rawCode)` → Verifies code existence, section/type restriction, prior redemption, and remaining uses.
- `redeemLabCodeForStudent(studentId, rawCode)` → Re-validates and inserts into `exam_access_code_redemptions`.

### `src/utils/trackRanking.ts`
- Constants: `QUESTIONS_PER_TRACK = 10`, `PASSING_SCORE = 6`, `WAITLIST_TOP_FAILED = 3`.
- `isPassingScore(score, totalItems)` / `getCompetencyLevel(score, totalItems)` → Passing check (`score >= 6`).
- `computePercentileRank(score, allScores)` → Percentage of scores strictly below `score`.
- `getRankingStatusLabel(status, score)` / `getRankingStatusStyle(status, score)` → Display label and badge colors.
- `computeTrackRankings(applicants, capacity)` / `recomputeTrackRankings(courseId)` / `recomputeTracksForStudent(ids)` / `recomputeAllTrackRankings()` → Per-track ranking functions.

### `src/utils/studentProfile.ts`, `schoolYear.ts`, `pagination.ts`, `userSession.ts`, `courseIcons.tsx`
- `studentProfile.ts`: `STUDENT_SECTIONS`, `STUDENT_TYPES`, `getStudentTypeBadgeStyle(studentType)`, `fetchSections()`.
- `schoolYear.ts`: `getStartYear(sy)`, `getSchoolYearFromDate(date)`, `generateSchoolYears(baseStartYear, bufferYears)`.
- `pagination.ts`: `getPaginationMeta(totalItems, currentPage, pageSize)`, `paginateItems(items, currentPage, pageSize)`.
- `userSession.ts`: `loadUserSession()`, `saveUserSession(session)`.
- `courseIcons.tsx`: `getCourseIconConfig(courseName)`, `CourseIcon`.

### `netlify/functions/send-sms.ts` & `scripts/generate-question-seed.mjs`
- `handler` (`netlify/functions/send-sms.ts`) — Proxies POST JSON `{ apikey, number, message, sendername }` to Semaphore SMS API v4.
- `dollarQuote(text, preferredTag)` (`scripts/generate-question-seed.mjs`) — Safely escapes text for SQL seed generation into `supabase/seed_navs_questions.sql`.
