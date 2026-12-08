CREATE TABLE IF NOT EXISTS application_siblings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL
    REFERENCES applications(id) ON DELETE CASCADE,
  full_name TEXT,
  school TEXT,
  has_other_nwef_application BOOLEAN,
  position SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS application_siblings_application_idx
  ON application_siblings (application_id, position);

ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS siblings_revision INTEGER NOT NULL DEFAULT 0;
