CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT,
  role TEXT DEFAULT 'admin',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  status TEXT DEFAULT 'active',
  enrollment_date DATE,
  notes TEXT,
  canvas_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT DEFAULT 'teacher',
  department TEXT,
  status TEXT DEFAULT 'active',
  avatar_url TEXT,
  canvas_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  instructor TEXT,
  category TEXT DEFAULT 'other',
  duration_weeks INTEGER,
  status TEXT DEFAULT 'active',
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  student_name TEXT,
  course_title TEXT,
  status TEXT DEFAULT 'enrolled',
  progress_percent INTEGER DEFAULT 0,
  grade TEXT DEFAULT 'N/A',
  enrolled_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  course_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  enrollment_id TEXT,
  due_date DATE,
  status TEXT DEFAULT 'pending',
  score NUMERIC,
  max_score NUMERIC DEFAULT 100,
  feedback TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quizzes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  course_id TEXT,
  student_id TEXT,
  enrollment_id TEXT,
  status TEXT DEFAULT 'not_started',
  score NUMERIC,
  max_score NUMERIC DEFAULT 100,
  due_date DATE,
  completed_date DATE,
  grade TEXT,
  subject TEXT,
  learning_goal TEXT,
  workbook_image_url TEXT,
  questions JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT DEFAULT 'info',
  target_audience TEXT DEFAULT 'all',
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canvas_sub_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id TEXT NOT NULL UNIQUE,
  parent_account_id TEXT,
  name TEXT NOT NULL,
  curriculum TEXT,
  phase TEXT,
  depth INTEGER,
  path TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canvas_active_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id TEXT NOT NULL UNIQUE,
  course_name TEXT,
  term_id TEXT,
  sub_account_id TEXT,
  last_synced_at TIMESTAMPTZ,
  sync_status TEXT DEFAULT 'pending',
  last_sync_error TEXT,
  submission_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canvas_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key TEXT NOT NULL UNIQUE,
  data_json TEXT,
  data_url TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canvas_course_teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_key TEXT NOT NULL UNIQUE,
  course_id TEXT NOT NULL,
  course_name TEXT,
  sub_account_id TEXT,
  curriculum TEXT,
  phase TEXT,
  user_id TEXT NOT NULL,
  user_name TEXT,
  user_email TEXT,
  role TEXT NOT NULL,
  canvas_enrollment_id TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canvas_staff_course_sync (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_key TEXT NOT NULL UNIQUE,
  staff_id TEXT NOT NULL,
  staff_name TEXT,
  staff_email TEXT,
  staff_avatar_url TEXT,
  course_id TEXT NOT NULL,
  course_title TEXT,
  course_code TEXT,
  course_html_url TEXT,
  sub_account_id TEXT,
  sub_account_name TEXT,
  parent_account_name TEXT,
  enrollment_type TEXT,
  phase TEXT,
  curriculum TEXT,
  is_language BOOLEAN DEFAULT false,
  is_foundation_phase BOOLEAN DEFAULT false,
  total_modules INTEGER DEFAULT 0,
  modules_with_content INTEGER DEFAULT 0,
  total_assignments INTEGER DEFAULT 0,
  total_quizzes INTEGER DEFAULT 0,
  term_breakdown JSONB DEFAULT '{}',
  week_breakdown JSONB DEFAULT '{}',
  block_error_count INTEGER DEFAULT 0,
  has_errors BOOLEAN DEFAULT false,
  course_data_url TEXT,
  sync_status TEXT DEFAULT 'pending',
  last_sync_error TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS canvas_submissions_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id TEXT NOT NULL UNIQUE,
  course_id TEXT NOT NULL,
  student_id TEXT,
  student_name TEXT,
  assignment_id TEXT,
  assignment_title TEXT,
  course_name TEXT,
  curriculum TEXT,
  phase TEXT,
  status TEXT,
  canvas_updated_at TIMESTAMPTZ,
  due_date TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  score NUMERIC,
  points_possible NUMERIC,
  quiz_id TEXT,
  canvas_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS page_visibility_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hidden_pages JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_assignment_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  completion_key TEXT NOT NULL UNIQUE,
  staff_id TEXT NOT NULL,
  staff_name TEXT,
  course_id TEXT NOT NULL,
  course_title TEXT,
  assignment_id TEXT NOT NULL,
  assignment_title TEXT,
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_module_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  completion_key TEXT NOT NULL UNIQUE,
  staff_id TEXT NOT NULL,
  staff_name TEXT,
  course_id TEXT NOT NULL,
  course_title TEXT,
  module_id TEXT NOT NULL,
  module_name TEXT,
  term_number INTEGER,
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_quiz_completions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  completion_key TEXT NOT NULL UNIQUE,
  staff_id TEXT NOT NULL,
  staff_name TEXT,
  course_id TEXT NOT NULL,
  course_title TEXT,
  quiz_id TEXT NOT NULL,
  quiz_title TEXT,
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL,
  student_name TEXT,
  sis_id TEXT,
  dob DATE,
  curriculum TEXT,
  phase TEXT,
  year INTEGER NOT NULL,
  term INTEGER NOT NULL,
  report_label TEXT,
  teacher_comments TEXT,
  status TEXT DEFAULT 'draft',
  pdf_url TEXT,
  canvas_file_id TEXT,
  generated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subject_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id TEXT NOT NULL,
  student_name TEXT,
  sis_id TEXT,
  course_id TEXT NOT NULL,
  subject_name TEXT,
  curriculum TEXT,
  phase TEXT,
  year INTEGER NOT NULL,
  term INTEGER NOT NULL,
  score NUMERIC,
  grade_level INTEGER,
  canvas_score_source TEXT DEFAULT 'canvas_current_score',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sync_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sync_time TEXT,
  sync_interval_minutes INTEGER DEFAULT 60,
  last_run_at TIMESTAMPTZ,
  enabled BOOLEAN DEFAULT true,
  monitored_staff JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for common lookups
CREATE INDEX IF NOT EXISTS idx_canvas_staff_sync_staff_id ON canvas_staff_course_sync(staff_id);
CREATE INDEX IF NOT EXISTS idx_canvas_staff_sync_course_id ON canvas_staff_course_sync(course_id);
CREATE INDEX IF NOT EXISTS idx_staff_module_comp_staff_id ON staff_module_completions(staff_id);
CREATE INDEX IF NOT EXISTS idx_staff_module_comp_course_id ON staff_module_completions(course_id);
CREATE INDEX IF NOT EXISTS idx_staff_quiz_comp_staff_id ON staff_quiz_completions(staff_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_student_id ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_assignments_enrollment_id ON assignments(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_subject_marks_student_id ON subject_marks(student_id);
CREATE INDEX IF NOT EXISTS idx_student_reports_student_id ON student_reports(student_id);
