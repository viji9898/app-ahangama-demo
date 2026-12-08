ALTER TABLE application_documents
  ADD COLUMN IF NOT EXISTS scan_result TEXT,
  ADD COLUMN IF NOT EXISTS scan_checked_at TIMESTAMPTZ;
