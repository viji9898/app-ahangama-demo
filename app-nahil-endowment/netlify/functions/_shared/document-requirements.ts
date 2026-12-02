export const MAX_DOCUMENT_FILE_SIZE = 10 * 1024 * 1024
export const ALLOWED_DOCUMENT_CONTENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const
export const DOCUMENT_TYPES = [
  'birth_certificate',
  'guardian_identity',
  'latest_school_report',
  'child_photo',
  'old_trinitian_proof',
  'sporting_evidence',
  'coach_reference',
] as const

export type DocumentType = (typeof DOCUMENT_TYPES)[number]

export interface DocumentRequirement {
  type: DocumentType
  label: string
  guidance: string
}

const COMMON_REQUIREMENTS: DocumentRequirement[] = [
  {
    type: 'birth_certificate',
    label: 'Child’s birth certificate',
    guidance: 'Upload a clear image or PDF showing the full certificate.',
  },
  {
    type: 'guardian_identity',
    label: 'Parent or guardian NIC or passport',
    guidance: 'Upload the identity document entered in this application.',
  },
  {
    type: 'latest_school_report',
    label: 'Latest school report',
    guidance: 'Upload the child’s most recent available school report.',
  },
  {
    type: 'child_photo',
    label: 'Recent photograph of the child',
    guidance: 'Upload a recent, clear photograph.',
  },
]

const STREAM_REQUIREMENTS: Record<'A' | 'B', DocumentRequirement[]> = {
  A: [
    {
      type: 'old_trinitian_proof',
      label: 'Proof of Old Trinitian status',
      guidance:
        'Upload a school leaving certificate, OBA card, or old school report.',
    },
  ],
  B: [
    {
      type: 'sporting_evidence',
      label: 'Sporting evidence',
      guidance:
        'Upload sporting certificates, selection letters, or ranking evidence.',
    },
    {
      type: 'coach_reference',
      label: 'Coach’s reference letter',
      guidance: 'Upload a signed reference from the child’s current coach.',
    },
  ],
}

export function requirementsForStream(
  stream: 'A' | 'B',
): DocumentRequirement[] {
  return [...COMMON_REQUIREMENTS, ...STREAM_REQUIREMENTS[stream]]
}
