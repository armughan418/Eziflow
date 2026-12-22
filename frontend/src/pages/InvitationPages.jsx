import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { AuthShell } from '../components/AuthShell';
import { PasswordInput } from '../components/PasswordInput';
import { Button } from '../components/ui';
import { api } from '../api/client';
import { getErrorMessage, passwordSchemaError } from '../utils/errors';
const password = z.string().refine((value) => !passwordSchemaError(value), {
    message: 'Use at least 12 characters and no more than 72 UTF-8 bytes.',
});
const invitationSchema = z.object({
    password,
    confirmation: z.string(),
}).refine((values) => values.password === values.confirmation, {
    path: ['confirmation'],
    message: 'Passwords do not match.',
});
export function InvitationPage() {
    const [params] = useSearchParams();
    const [error, setError] = useState('');
    const [accepted, setAccepted] = useState(false);
    const navigate = useNavigate();
    const token = params.get('token');
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
        resolver: zodResolver(invitationSchema),
    });
    async function submit(values) {
        setError('');
        try {
            await api.post('/auth/accept-invitation', { token, password: values.password });
            setAccepted(true);
        }
        catch (cause) {
            setError(getErrorMessage(cause));
        }
    }
    return (<AuthShell title="Set up your employee account" description="Create a secure password to accept your organization invitation.">
      {accepted ? (<div className="space-y-4">
          <p role="status" className="rounded-lg border border-blue-100 bg-primary-light p-4 text-sm leading-6 text-heading">Account created. Follow the verification link sent to your email before signing in.</p>
          <Button onClick={() => navigate('/login')} className="w-full">Go to sign in</Button>
        </div>) : (<form className="space-y-5" onSubmit={handleSubmit(submit)}>
          <PasswordInput {...register('password')} label="Password" autoComplete="new-password" error={errors.password?.message}/>
          <PasswordInput {...register('confirmation')} label="Confirm password" autoComplete="new-password" error={errors.confirmation?.message}/>
          {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}
          <Button type="submit" loading={isSubmitting} disabled={!token} className="w-full">{isSubmitting ? 'Creating account…' : 'Accept invitation'}</Button>
          {!token && <p role="alert" className="text-sm text-danger">This invitation link is missing its token.</p>}
        </form>)}
      <Link to="/login" className="mt-6 block text-center text-sm font-semibold text-primary transition hover:text-primary-hover">Back to sign in</Link>
    </AuthShell>);
}
export function VerifyEmailPage() {
    const [params] = useSearchParams();
    const token = params.get('token');
    const [status, setStatus] = useState(token ? 'pending' : 'error');
    const [message, setMessage] = useState(token ? 'Verifying your email…' : 'This verification link is missing its token.');
    const started = useRef(false);
    useEffect(() => {
        if (!token || started.current)
            return;
        started.current = true;
        void api.post('/auth/verify-email', { token })
            .then(() => {
            setStatus('success');
            setMessage('Your email is verified. You can now sign in.');
        })
            .catch((cause) => {
            setStatus('error');
            setMessage(getErrorMessage(cause, 'This verification link is invalid or expired.'));
        });
    }, [token]);
    return (<AuthShell title="Email verification" description="Confirming your employee email address.">
      <p role={status === 'error' ? 'alert' : 'status'} className={`rounded-lg border p-4 text-sm leading-6 ${status === 'error' ? 'border-red-100 bg-red-50 text-red-800' : 'border-blue-100 bg-primary-light text-heading'}`}>
        {message}
      </p>
      <Link to="/login" className="mt-6 block text-center text-sm font-semibold text-primary transition hover:text-primary-hover">Continue to sign in</Link>
    </AuthShell>);
}
