CREATE TABLE IF NOT EXISTS course_grading_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id TEXT NOT NULL,
  course_name TEXT,
  term INTEGER NOT NULL,
  year INTEGER NOT NULL,
  group_id TEXT NOT NULL,
  group_name TEXT,
  weight NUMERIC NOT NULL DEFAULT 0,
  included BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (course_id, term, year, group_id)
);

CREATE INDEX IF NOT EXISTS idx_grading_config_course_period ON course_grading_config(course_id, term, year);
