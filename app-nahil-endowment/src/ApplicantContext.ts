import { useOutletContext } from 'react-router-dom'

interface ApplicantUser {
  email: string
}

export interface ApplicantContext {
  user: ApplicantUser
}

export function useApplicant(): ApplicantContext {
  return useOutletContext<ApplicantContext>()
}
