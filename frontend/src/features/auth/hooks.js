import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '../../api/client';
import { queryClient } from '../../api/queryClient';
import { currentUserKey, useAuth } from './authContext';
import { hasPermission } from '../../utils/permissions';
export { currentUserKey };
export function useCurrentUser(enabled = true) {
    const auth = useAuth();
    return {
        data: enabled ? auth.user : undefined,
        isPending: enabled && auth.loading,
        isError: enabled && Boolean(auth.error),
        error: auth.error,
    };
}
export function usePermissions() {
    const { data: user } = useCurrentUser();
    return {
        role: user?.role,
        isAdmin: user?.role === 'ADMIN',
        can: (permission) => hasPermission(user?.role, permission),
    };
}
export function useLogin() {
    const auth = useAuth();
    return useMutation({
        mutationFn: async (input) => {
            const { data } = await api.post('/auth/login', input);
            return data.data;
        },
        onSuccess: (data) => {
            auth.setMfaRequired(Boolean(data.mfaRequired));
        },
    });
}
export function useVerifyMfa() {
    const auth = useAuth();
    return useMutation({
        mutationFn: async (otp) => {
            const { data } = await api.post('/auth/mfa/verify', { otp });
            return data.data.user;
        },
        onSuccess: (user) => {
            auth.setUser(user);
            auth.setMfaRequired(false);
        },
    });
}
export function useLogout() {
    const auth = useAuth();
    return useMutation({
        mutationFn: () => api.post('/auth/logout'),
        onSettled: () => {
            auth.setUser(null);
            auth.setMfaRequired(false);
        },
    });
}
export function useSessions() {
    return useQuery({
        queryKey: ['security', 'sessions'],
        queryFn: async () => {
            const { data } = await api.get('/auth/sessions');
            return data.data.sessions;
        },
    });
}
export function useRevokeSession() {
    return useMutation({
        mutationFn: (sessionId) => api.delete(`/auth/sessions/${sessionId}`),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['security', 'sessions'] }),
    });
}
export function useForgotPassword() {
    return useMutation({
        mutationFn: (email) => api.post('/auth/forgot-password', { email }),
    });
}
export function useResetPassword() {
    return useMutation({
        mutationFn: ({ token, password }) => api.post('/auth/reset-password', { token, password }),
    });
}
export function useChangePassword() {
    return useMutation({
        mutationFn: ({ currentPassword, password }) => api.patch('/auth/change-password', { currentPassword, password }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: currentUserKey }),
    });
}
