ALTER TABLE students
  ADD COLUMN IF NOT EXISTS dob DATE,
  ADD COLUMN IF NOT EXISTS sis_id TEXT,
  ADD COLUMN IF NOT EXISTS curriculum TEXT,
  ADD COLUMN IF NOT EXISTS phase TEXT,
  ADD COLUMN IF NOT EXISTS grade TEXT,
  ADD COLUMN IF NOT EXISTS custom_fields JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_students_canvas_id ON students(canvas_id);
CREATE INDEX IF NOT EXISTS idx_students_curriculum_phase ON students(curriculum, phase);
