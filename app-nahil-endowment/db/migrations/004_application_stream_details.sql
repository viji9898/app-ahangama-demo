CREATE TABLE IF NOT EXISTS application_stream_details (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE
    REFERENCES applications(id) ON DELETE CASCADE,
  old_trinitian_name TEXT,
  trinity_joined_year SMALLINT CHECK (
    trinity_joined_year IS NULL
    OR trinity_joined_year BETWEEN 1900 AND 2100
  ),
  trinity_left_year SMALLINT CHECK (
    trinity_left_year IS NULL
    OR trinity_left_year BETWEEN 1900 AND 2100
  ),
  old_trinitian_admission_number TEXT,
  oba_membership_number TEXT,
  trinity_house TEXT,
  support_tuition BOOLEAN NOT NULL DEFAULT FALSE,
  support_boarding BOOLEAN NOT NULL DEFAULT FALSE,
  support_books BOOLEAN NOT NULL DEFAULT FALSE,
  support_uniform BOOLEAN NOT NULL DEFAULT FALSE,
  support_other BOOLEAN NOT NULL DEFAULT FALSE,
  support_other_details TEXT,
  circumstances TEXT,
  sports TEXT,
  position_event TEXT,
  competition_level TEXT CHECK (
    competition_level IS NULL
    OR competition_level IN (
      'school',
      'district',
      'provincial',
      'national',
      'international'
    )
  ),
  best_results TEXT,
  current_coach_name TEXT,
  current_coach_contact TEXT,
  profile_links TEXT,
  trinity_recruiter_name TEXT,
  first_recruitment_contact_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    trinity_joined_year IS NULL
    OR trinity_left_year IS NULL
    OR trinity_joined_year <= trinity_left_year
  )
);
