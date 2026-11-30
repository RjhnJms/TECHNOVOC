-- Run this in the Supabase SQL editor to support issuing laboratory batch codes per section.

alter table exam_access_codes
  add column if not exists section text;

create index if not exists exam_access_codes_section_idx
  on exam_access_codes (section);
