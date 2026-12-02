CREATE TABLE IF NOT EXISTS application_guardians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE
    REFERENCES applications(id) ON DELETE CASCADE,
  full_name TEXT,
  relationship TEXT CHECK (
    relationship IS NULL
    OR relationship IN ('mother', 'father', 'legal_guardian')
  ),
  identity_document_type TEXT CHECK (
    identity_document_type IS NULL
    OR identity_document_type IN ('nic', 'passport')
  ),
  identity_document_number TEXT,
  address TEXT,
  mobile_number TEXT,
  email TEXT,
  occupation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
