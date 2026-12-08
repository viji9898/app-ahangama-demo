interface AuthConfig {
  authSecret: string
  databaseUrl: string
  sendgridApiKey: string
  sendgridFromEmail: string
  sendgridFromName: string
}

export interface StorageConfig {
  accessKeyId: string
  bucket: string
  region: string
  secretAccessKey: string
}

export interface AdminAuthConfig {
  authSecret: string
  databaseUrl: string
  googleClientId: string
  totpEncryptionKey: string
}

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim()

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }

  return value
}

export function getAuthConfig(): AuthConfig {
  return {
    authSecret: requiredEnvironmentVariable('AUTH_SECRET'),
    databaseUrl: requiredEnvironmentVariable('NEON_DATABASE_URL'),
    sendgridApiKey: requiredEnvironmentVariable('SENDGRID_API_KEY'),
    sendgridFromEmail: requiredEnvironmentVariable('SENDGRID_FROM_EMAIL'),
    sendgridFromName:
      process.env.SENDGRID_FROM_NAME?.trim() || 'NWEF Applications',
  }
}

export function getSessionConfig(): Pick<
  AuthConfig,
  'authSecret' | 'databaseUrl'
> {
  return {
    authSecret: requiredEnvironmentVariable('AUTH_SECRET'),
    databaseUrl: requiredEnvironmentVariable('NEON_DATABASE_URL'),
  }
}

export function getStorageConfig(): StorageConfig {
  return {
    accessKeyId: requiredEnvironmentVariable('S3_ACCESS_KEY_ID'),
    bucket: requiredEnvironmentVariable('S3_BUCKET'),
    region: requiredEnvironmentVariable('S3_REGION'),
    secretAccessKey: requiredEnvironmentVariable('S3_SECRET_ACCESS_KEY'),
  }
}

export function getAdminAuthConfig(): AdminAuthConfig {
  return {
    authSecret: requiredEnvironmentVariable('AUTH_SECRET'),
    databaseUrl: requiredEnvironmentVariable('NEON_DATABASE_URL'),
    googleClientId: requiredEnvironmentVariable('GOOGLE_CLIENT_ID'),
    totpEncryptionKey: requiredEnvironmentVariable(
      'ADMIN_TOTP_ENCRYPTION_KEY',
    ),
  }
}
