import { useState } from 'react';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { AuthShell } from '../components/AuthShell';
import { PasswordInput } from '../components/PasswordInput';
import { Button, Input } from '../components/ui';
import { useLogin } from '../features/auth/hooks';
import { getErrorMessage } from '../utils/errors';
const schema = z.object({
    email: z.string().trim().email('Enter a valid work email.'),
    password: z.string().min(1, 'Enter your password.'),
}).strict();
export function LoginPage() {
    const [formError, setFormError] = useState('');
    const login = useLogin();
    const navigate = useNavigate();
    const { register, handleSubmit, formState: { errors } } = useForm({
        resolver: zodResolver(schema),
        defaultValues: { email: '', password: '' },
    });
    async function submit(values) {
        setFormError('');
        try {
            const result = await login.mutateAsync(values);
            navigate(result.mfaRequired ? '/mfa' : '/dashboard', {
                replace: true,
                state: { expiresIn: result.expiresIn, resendAfter: result.resendAfter },
            });
        }
        catch (error) {
            setFormError(getErrorMessage(error, 'Unable to sign in. Check your details and try again.'));
        }
    }
    return (<AuthShell title="Welcome back" description="Sign in to your organization's secure CRM workspace.">
      <form className="space-y-5" onSubmit={handleSubmit(submit)} noValidate>
        <Input {...register('email')} id="email" label="Work email" type="email" autoComplete="username" placeholder="you@company.com" error={errors.email?.message}/>
        <PasswordInput {...register('password')} label="Password" autoComplete="current-password" placeholder="Enter your password" error={errors.password?.message}/>
        {formError && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3.5 py-3 text-sm text-red-800">{formError}</p>}
        <div className="flex justify-end">
          <Link className="text-sm font-semibold text-primary transition hover:text-primary-hover" to="/forgot-password">Forgot password?</Link>
        </div>
        <Button type="submit" loading={login.isPending} className="w-full">
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-center text-xs leading-5 text-secondary">
        Employee accounts are created by your organization administrator.
      </p>
    </AuthShell>);
}
