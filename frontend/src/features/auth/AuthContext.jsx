import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api, clearCsrfToken, setAuthenticationExpiredHandler } from '../../api/client'
import { AuthContext, currentUserKey } from './authContext'

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [mfaRequired, setMfaRequired] = useState(false)
  const currentUser = useQuery({
    queryKey: currentUserKey,
    queryFn: async () => {
      const { data } = await api.get('/auth/me')
      return data.data.user
    },
    retry: false,
  })

  const setUser = useCallback((user) => {
    queryClient.setQueryData(currentUserKey, user)
  }, [queryClient])

  const handleAuthenticationExpired = useCallback(() => {
    clearCsrfToken()
    setMfaRequired(false)
    setUser(null)
  }, [setUser])

  useEffect(() => {
    setAuthenticationExpiredHandler(handleAuthenticationExpired)
    return () => setAuthenticationExpiredHandler(null)
  }, [handleAuthenticationExpired])

  const value = useMemo(() => ({
    user: currentUser.data || null,
    loading: currentUser.isPending,
    error: currentUser.error,
    mfaRequired,
    setMfaRequired,
    setUser,
    refreshUser: currentUser.refetch,
  }), [
    currentUser.data,
    currentUser.error,
    currentUser.isPending,
    currentUser.refetch,
    mfaRequired,
    setUser,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
