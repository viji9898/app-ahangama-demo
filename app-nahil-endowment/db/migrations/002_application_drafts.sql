CREATE TABLE IF NOT EXISTS intakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  year INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'open', 'closed')),
  opens_at TIMESTAMPTZ,
  closes_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (name, year)
);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_user_id UUID NOT NULL
    REFERENCES applicant_users(id) ON DELETE CASCADE,
  intake_id UUID NOT NULL REFERENCES intakes(id),
  stream TEXT NOT NULL CHECK (stream IN ('A', 'B')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft')),
  current_step TEXT NOT NULL DEFAULT 'child',
  completion_percentage SMALLINT NOT NULL DEFAULT 0
    CHECK (completion_percentage BETWEEN 0 AND 100),
  application_number TEXT UNIQUE,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS applications_applicant_updated_idx
  ON applications (applicant_user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS application_children (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE
    REFERENCES applications(id) ON DELETE CASCADE,
  full_name TEXT,
  date_of_birth DATE,
  current_school TEXT,
  current_grade TEXT,
  trinity_grade TEXT,
  trinity_admission_number TEXT,
  attendance_type TEXT CHECK (
    attendance_type IS NULL OR attendance_type IN ('day', 'boarder')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO intakes (name, year, status)
VALUES ('2027 Main Intake', 2027, 'draft')
ON CONFLICT (name, year) DO NOTHING;
