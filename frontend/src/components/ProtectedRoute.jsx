import { Navigate, Outlet } from 'react-router-dom';
import { useCurrentUser } from '../features/auth/hooks';
import { LoadingSpinner } from './ui';
export function ProtectedRoute() {
    const query = useCurrentUser();
    if (query.isPending) {
        return <main className="grid min-h-screen place-items-center" aria-live="polite"><LoadingSpinner label="Checking your secure session" /></main>;
    }
    if (query.isError || !query.data)
        return <Navigate to="/login" replace/>;
    return <Outlet />;
}
