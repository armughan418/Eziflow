import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthShell } from '../components/AuthShell';
import { Button } from '../components/ui';
import { api } from '../api/client';
import { getErrorMessage } from '../utils/errors';
import { useVerifyMfa } from '../features/auth/hooks';
import { toast } from 'sonner';
export function MfaPage() {
    const [digits, setDigits] = useState(['', '', '', '', '', '']);
    const location = useLocation();
    const [seconds, setSeconds] = useState(location.state?.resendAfter || 60);
    const [expiresIn, setExpiresIn] = useState(location.state?.expiresIn || 300);
    const [error, setError] = useState('');
    const inputs = useRef([]);
    const verify = useVerifyMfa();
    const navigate = useNavigate();
    const resend = useMutation({
        mutationFn: () => api.post('/auth/mfa/resend'),
    });
    const otp = digits.join('');
    useEffect(() => {
        if (seconds <= 0)
            return;
        const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [seconds]);
    useEffect(() => {
        if (expiresIn <= 0)
            return;
        const timer = window.setTimeout(() => setExpiresIn((value) => value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [expiresIn]);
    function updateDigit(index, value) {
        const digit = value.replace(/\D/g, '').slice(-1);
        setDigits((current) => current.map((item, position) => position === index ? digit : item));
        if (digit && index < 5)
            inputs.current[index + 1]?.focus();
    }
    function pasteCode(event) {
        const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
        if (!pasted)
            return;
        event.preventDefault();
        setDigits(Array.from({ length: 6 }, (_, index) => pasted[index] || ''));
        inputs.current[Math.min(pasted.length, 5)]?.focus();
    }
    function handleKeyDown(index, event) {
        if (event.key === 'Backspace' && !digits[index] && index > 0)
            inputs.current[index - 1]?.focus();
        if (event.key === 'ArrowLeft' && index > 0)
            inputs.current[index - 1]?.focus();
        if (event.key === 'ArrowRight' && index < 5)
            inputs.current[index + 1]?.focus();
    }
    async function submit(event) {
        event.preventDefault();
        setError('');
        try {
            await verify.mutateAsync(otp);
            navigate('/dashboard', { replace: true });
        }
        catch (cause) {
            setError(getErrorMessage(cause, 'The verification code could not be confirmed.'));
        }
    }
    async function resendCode() {
        try {
            const response = await resend.mutateAsync();
            setDigits(['', '', '', '', '', '']);
            setSeconds(response.data.data.resendAfter);
            setExpiresIn(response.data.data.expiresIn);
            inputs.current[0]?.focus();
            toast.success('A new verification code was sent');
        }
        catch (cause) {
            setError(getErrorMessage(cause));
        }
    }
    return (<AuthShell title="Verify your identity" description="Enter the six-digit code sent to your registered email address.">
      <form className="space-y-5" onSubmit={submit}>
        <div className="flex justify-between gap-1.5 sm:gap-2" onPaste={pasteCode}>
          {digits.map((digit, index) => (<input key={index} ref={(element) => { inputs.current[index] = element; }} value={digit} onChange={(event) => updateDigit(index, event.target.value)} onKeyDown={(event) => handleKeyDown(index, event)} inputMode="numeric" autoComplete={index === 0 ? 'one-time-code' : 'off'} aria-label={`Verification digit ${index + 1}`} className="h-12 min-w-0 w-11 flex-1 rounded-lg border border-border bg-white text-center text-lg font-semibold text-heading shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 sm:flex-none"/>))}
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2.5 text-sm text-red-800">{error}</p>}
        <Button type="submit" loading={verify.isPending} disabled={otp.length !== 6 || expiresIn <= 0} className="w-full">
          {verify.isPending ? 'Verifying…' : 'Verify and continue'}
        </Button>
        <p className="text-center text-sm text-secondary">
          {seconds > 0 ? `Resend code in ${seconds}s` : (<button type="button" onClick={resendCode} disabled={resend.isPending} className="font-semibold text-primary transition hover:text-primary-hover disabled:opacity-50">
              {resend.isPending ? 'Sending…' : 'Resend code'}
            </button>)}
        </p>
        <p className="text-center text-xs text-secondary" aria-live="polite">
          Code expires in {Math.floor(expiresIn / 60)}:{String(expiresIn % 60).padStart(2, '0')}
        </p>
      </form>
      <Link to="/login" className="mt-6 block text-center text-sm font-medium text-secondary transition hover:text-primary">Back to sign in</Link>
    </AuthShell>);
}
