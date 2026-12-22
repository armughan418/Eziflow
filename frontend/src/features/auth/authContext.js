import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)
export const currentUserKey = ['auth', 'me']

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return auth
}
