import { useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { api } from '../api/client';
import { AuthShell } from '../components/AuthShell';
import { PasswordInput } from '../components/PasswordInput';
import { Button, Input, PageHeader } from '../components/ui';
import { getErrorMessage, passwordSchemaError } from '../utils/errors';
import { queryClient } from '../api/queryClient';
const emailSchema = z.object({ email: z.string().trim().email('Enter a valid email address.') }).strict();
const newPassword = z.string().refine((value) => !passwordSchemaError(value), {
    message: 'Use at least 12 characters and no more than 72 UTF-8 bytes.',
});
export function ForgotPasswordPage() {
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
        resolver: zodResolver(emailSchema),
    });
    async function submit(values) {
        setError('');
        try {
            await api.post('/auth/forgot-password', values);
            setSent(true);
        }
        catch (cause) {
            setError(getErrorMessage(cause));
        }
    }
    return (<AuthShell title="Reset your password" description="We'll send a reset link if the account is eligible.">
      {sent ? (<div role="status" className="rounded-lg border border-blue-100 bg-primary-light p-4 text-sm leading-6 text-heading">
          If an eligible account exists, password reset instructions have been sent.
        </div>) : (<form className="space-y-5" onSubmit={handleSubmit(submit)}>
          <Input {...register('email')} id="email" label="Work email" type="email" autoComplete="email" placeholder="you@company.com" error={errors.email?.message}/>
          {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}
          <Button type="submit" loading={isSubmitting} className="w-full">{isSubmitting ? 'Sending…' : 'Send reset link'}</Button>
        </form>)}
      <Link to="/login" className="mt-6 block text-center text-sm font-semibold text-primary transition hover:text-primary-hover">Back to sign in</Link>
    </AuthShell>);
}
const resetSchema = z.object({
    password: newPassword,
    confirmation: z.string(),
}).refine((values) => values.password === values.confirmation, {
    path: ['confirmation'],
    message: 'Passwords do not match.',
});
const changeSchema = z.object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    password: newPassword,
    confirmation: z.string(),
}).refine((values) => values.password === values.confirmation, {
    path: ['confirmation'],
    message: 'Passwords do not match.',
});
export function ResetPasswordPage() {
    const [params] = useSearchParams();
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
        resolver: zodResolver(resetSchema),
    });
    async function submit(values) {
        setError('');
        try {
            await api.post('/auth/reset-password', { token: params.get('token'), password: values.password });
            toast.success('Password reset. Sign in with your new password.');
            navigate('/login', { replace: true });
        }
        catch (cause) {
            setError(getErrorMessage(cause));
        }
    }
    return (<AuthShell title="Choose a new password" description="Use a passphrase of at least 12 characters.">
      <form className="space-y-5" onSubmit={handleSubmit(submit)}>
        <PasswordInput {...register('password')} label="New password" autoComplete="new-password" error={errors.password?.message}/>
        <PasswordInput {...register('confirmation')} label="Confirm password" autoComplete="new-password" error={errors.confirmation?.message}/>
        {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}
        <Button type="submit" loading={isSubmitting} disabled={!params.get('token')} className="w-full">{isSubmitting ? 'Saving…' : 'Reset password'}</Button>
      </form>
    </AuthShell>);
}
export function ChangePasswordPage() {
    const [error, setError] = useState('');
    const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
        resolver: zodResolver(changeSchema),
    });
    async function submit(values) {
        setError('');
        try {
            await api.patch('/auth/change-password', {
                currentPassword: values.currentPassword,
                password: values.password,
            });
            await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
            reset();
            toast.success('Password changed. Other active sessions were signed out.');
        }
        catch (cause) {
            setError(getErrorMessage(cause));
        }
    }
    return (<section className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Account settings" title="Change password" description="Keep your account secure with a strong, unique passphrase."/>
      <div className="rounded-card border border-border bg-white p-5 card-shadow sm:p-7">
        <div className="mb-6 rounded-lg border border-blue-100 bg-primary-light p-4">
          <p className="text-sm font-semibold text-heading">Password requirements</p>
          <p className="mt-1 text-sm leading-5 text-secondary">Use at least 12 characters. Passwords are limited to 72 UTF-8 bytes.</p>
        </div>
        <form className="max-w-xl space-y-5" onSubmit={handleSubmit(submit)}>
        <PasswordInput {...register('currentPassword')} label="Current password" autoComplete="current-password" error={errors.currentPassword?.message}/>
        <PasswordInput {...register('password')} label="New password" autoComplete="new-password" error={errors.password?.message}/>
        <PasswordInput {...register('confirmation')} label="Confirm new password" autoComplete="new-password" error={errors.confirmation?.message}/>
        {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}
        <Button type="submit" loading={isSubmitting}>{isSubmitting ? 'Saving…' : 'Update password'}</Button>
        </form>
      </div>
    </section>);
}
