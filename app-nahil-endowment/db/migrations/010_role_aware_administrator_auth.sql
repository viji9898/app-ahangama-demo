ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS is_protected BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE admin_users
SET is_protected = TRUE
WHERE role = 'super_admin'
  AND status = 'active';

ALTER TABLE admin_users
  DROP CONSTRAINT IF EXISTS admin_users_protected_super_admin_check;

ALTER TABLE admin_users
  ADD CONSTRAINT admin_users_protected_super_admin_check CHECK (
    NOT is_protected
    OR (role = 'super_admin' AND status = 'active')
  );

UPDATE admin_users
SET
  totp_secret_encrypted = NULL,
  totp_enrolled_at = NULL,
  updated_at = NOW()
WHERE role <> 'super_admin'
  AND (
    totp_secret_encrypted IS NOT NULL
    OR totp_enrolled_at IS NOT NULL
  );

DELETE FROM admin_recovery_codes
WHERE admin_user_id IN (
  SELECT id
  FROM admin_users
  WHERE role <> 'super_admin'
);

UPDATE admin_login_challenges
SET consumed_at = NOW()
WHERE consumed_at IS NULL
  AND admin_user_id IN (
    SELECT id
    FROM admin_users
    WHERE role <> 'super_admin'
  );
