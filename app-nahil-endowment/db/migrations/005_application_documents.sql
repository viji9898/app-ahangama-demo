CREATE TABLE IF NOT EXISTS application_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL
    REFERENCES applications(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL CHECK (
    document_type IN (
      'birth_certificate',
      'guardian_identity',
      'latest_school_report',
      'child_photo',
      'old_trinitian_proof',
      'sporting_evidence',
      'coach_reference'
    )
  ),
  original_filename TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  content_type TEXT NOT NULL CHECK (
    content_type IN ('application/pdf', 'image/jpeg', 'image/png')
  ),
  size_bytes INTEGER NOT NULL CHECK (
    size_bytes > 0 AND size_bytes <= 10485760
  ),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'uploaded')
  ),
  scan_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    scan_status IN ('pending', 'clean', 'infected', 'error')
  ),
  uploaded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, document_type)
);

CREATE INDEX IF NOT EXISTS application_documents_application_idx
  ON application_documents (application_id);
