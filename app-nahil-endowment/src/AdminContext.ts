import { useOutletContext } from 'react-router-dom'

export type AdminRole =
  | 'admin_officer'
  | 'screening_reviewer'
  | 'super_admin'

export interface AdminUser {
  email: string
  role: AdminRole
}

export interface AdminContext {
  user: AdminUser
}

export function useAdmin(): AdminContext {
  return useOutletContext<AdminContext>()
}
