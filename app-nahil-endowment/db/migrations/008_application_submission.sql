CREATE SEQUENCE IF NOT EXISTS application_number_sequence START WITH 1;

ALTER TABLE applications
  DROP CONSTRAINT IF EXISTS applications_status_check;

ALTER TABLE applications
  ADD CONSTRAINT applications_status_check
  CHECK (status IN ('draft', 'submitted'));

CREATE TABLE IF NOT EXISTS application_declarations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE
    REFERENCES applications(id) ON DELETE RESTRICT,
  signer_user_id UUID NOT NULL
    REFERENCES applicant_users(id) ON DELETE RESTRICT,
  signer_name TEXT NOT NULL,
  information_accurate BOOLEAN NOT NULL,
  documents_genuine BOOLEAN NOT NULL,
  data_processing_consent BOOLEAN NOT NULL,
  declaration_version TEXT NOT NULL,
  client_address_hash TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    information_accurate
    AND documents_genuine
    AND data_processing_consent
  )
);

CREATE TABLE IF NOT EXISTS application_submission_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL UNIQUE
    REFERENCES applications(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sent', 'failed')),
  attempt_count SMALLINT NOT NULL DEFAULT 0,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS application_submission_emails_retry_idx
  ON application_submission_emails (status, updated_at)
  WHERE status IN ('pending', 'failed');

CREATE OR REPLACE FUNCTION prevent_submitted_application_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  target_application_id UUID;
BEGIN
  target_application_id := NEW.application_id;

  IF NOT EXISTS (
    SELECT 1
    FROM applications
    WHERE id = target_application_id
      AND status = 'draft'
  ) THEN
    RAISE EXCEPTION 'Submitted applications cannot be changed.'
      USING ERRCODE = '55000';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS lock_submitted_child_details
  ON application_children;
CREATE TRIGGER lock_submitted_child_details
  BEFORE INSERT OR UPDATE ON application_children
  FOR EACH ROW EXECUTE FUNCTION prevent_submitted_application_changes();

DROP TRIGGER IF EXISTS lock_submitted_guardian_details
  ON application_guardians;
CREATE TRIGGER lock_submitted_guardian_details
  BEFORE INSERT OR UPDATE ON application_guardians
  FOR EACH ROW EXECUTE FUNCTION prevent_submitted_application_changes();

DROP TRIGGER IF EXISTS lock_submitted_stream_details
  ON application_stream_details;
CREATE TRIGGER lock_submitted_stream_details
  BEFORE INSERT OR UPDATE ON application_stream_details
  FOR EACH ROW EXECUTE FUNCTION prevent_submitted_application_changes();

DROP TRIGGER IF EXISTS lock_submitted_sibling_details
  ON application_siblings;
CREATE TRIGGER lock_submitted_sibling_details
  BEFORE INSERT OR UPDATE ON application_siblings
  FOR EACH ROW EXECUTE FUNCTION prevent_submitted_application_changes();

DROP TRIGGER IF EXISTS lock_submitted_documents
  ON application_documents;
CREATE TRIGGER lock_submitted_documents
  BEFORE INSERT OR UPDATE ON application_documents
  FOR EACH ROW EXECUTE FUNCTION prevent_submitted_application_changes();
