import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type AuthUser,
} from '@skillswap/shared';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import {
  BrandLogo,
  Button,
  Card,
  Checkbox,
  Input,
  ProgressBar,
  useToast,
} from '../../design-system';
import { API_BASE_URL, ApiClientError, apiFetch } from '../../lib/api';
import { useAuthStore } from '../../lib/auth';
import { getBrowserTimeZone } from '../../lib/time';

function passwordScore(pw: string): { score: number; label: string } {
  let s = 0;
  if (pw.length >= 10) s += 25;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s += 25;
  if (/\d/.test(pw)) s += 25;
  if (/[^a-zA-Z0-9]/.test(pw) || pw.length >= 14) s += 25;
  const label = s <= 25 ? 'Weak' : s <= 50 ? 'Fair' : s <= 75 ? 'Good' : 'Strong';
  return { score: s, label };
}

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  cancelled: 'Google sign-in was cancelled. You can try again anytime.',
  invalid_state: 'Your Google sign-in session expired or could not be verified. Please try again.',
  email_missing: 'Google did not provide an email address for your account.',
  email_unverified: 'Your Google account email must be verified before signing in.',
  account_suspended: 'Your SkillSwap account has been suspended.',
  oauth_failed: 'Google sign-in failed. Please try again or sign in with your email and password.',
};

export function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useToast();
  const setSession = useAuthStore((s) => s.setSession);
  const oauthErrorCode = searchParams.get('oauth_error');
  const initialOauthError = oauthErrorCode
    ? (OAUTH_ERROR_MESSAGES[oauthErrorCode] ?? OAUTH_ERROR_MESSAGES.oauth_failed ?? null)
    : null;
  const [serverError, setServerError] = React.useState<string | null>(initialOauthError);

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      const res = await apiFetch<{ accessToken: string; user: AuthUser }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(res.accessToken, res.user);
      notify({ title: 'Welcome back', variant: 'success' });
      navigate(res.user.profileCompletion < 50 ? '/app/onboarding' : '/app/discover');
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to sign in');
    }
  });

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-6">
        <div className="flex items-start gap-3">
          <BrandLogo size="sm" />
          <div>
            <h1 className="text-2xl font-semibold text-text">Sign in to SkillSwap</h1>
            <p className="mt-1 text-sm text-muted">Enter your university or personal email.</p>
          </div>
        </div>

        {serverError && (
          <p role="alert" className="rounded-control border border-danger/40 bg-red-500/10 p-3 text-xs text-danger">
            {serverError}
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={form.formState.errors.email?.message}
            {...form.register('email')}
          />
          <Input
            label="Password"
            type="password"
            autoComplete="current-password"
            error={form.formState.errors.password?.message}
            {...form.register('password')}
          />
          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-xs font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Sign in
          </Button>
        </form>

        <div className="border-t border-border pt-4 space-y-3">
          <a href={`${API_BASE_URL}/api/v1/auth/google`} className="block">
            <Button variant="secondary" className="w-full" type="button">
              Continue with Google
            </Button>
          </a>
          <p className="text-center text-xs text-muted">
            New to SkillSwap?{' '}
            <Link to="/register" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}

export function RegisterPage() {
  const { notify } = useToast();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [doneEmail, setDoneEmail] = React.useState<string | null>(null);

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      displayName: '',
      timezone: getBrowserTimeZone(),
      acceptTerms: true,
    },
  });

  const pw = form.watch('password') ?? '';
  const strength = passwordScore(pw);

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      await apiFetch('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setDoneEmail(values.email);
      notify({ title: 'Account created', description: 'Check your inbox to verify your email.', variant: 'success' });
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Registration failed');
    }
  });

  if (doneEmail) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <Card className="space-y-4 text-center">
          <h1 className="text-xl font-semibold text-text">Check your email</h1>
          <p className="text-sm text-muted">
            We sent a verification link to <span className="font-medium text-text">{doneEmail}</span>.
          </p>
          <Link to="/login">
            <Button className="w-full">Go to Sign in</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-6">
        <div className="flex items-start gap-3">
          <BrandLogo size="sm" />
          <div>
            <h1 className="text-2xl font-semibold text-text">Create your account</h1>
            <p className="mt-1 text-sm text-muted">
              Use a verified college email to earn a Verified Student badge.
            </p>
          </div>
        </div>

        {serverError && (
          <p role="alert" className="rounded-control border border-danger/40 bg-red-500/10 p-3 text-xs text-danger">
            {serverError}
          </p>
        )}

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Full name"
            autoComplete="name"
            error={form.formState.errors.displayName?.message}
            {...form.register('displayName')}
          />
          <Input
            label="Email"
            type="email"
            autoComplete="email"
            error={form.formState.errors.email?.message}
            {...form.register('email')}
          />
          <div className="space-y-2">
            <Input
              label="Password"
              type="password"
              autoComplete="new-password"
              helperText="At least 10 characters with mixed case, number, or symbol"
              error={form.formState.errors.password?.message}
              {...form.register('password')}
            />
            {pw.length > 0 && <ProgressBar value={strength.score} label={`Strength: ${strength.label}`} />}
          </div>
          <Checkbox
            label="I am 18+ or an institution-verified student and accept the privacy policy"
            checked={form.watch('acceptTerms') === true}
            onCheckedChange={(v) => form.setValue('acceptTerms', v as true, { shouldValidate: true })}
            error={form.formState.errors.acceptTerms?.message}
          />
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Create account
          </Button>
        </form>

        <div className="border-t border-border pt-4 space-y-3">
          <a href={`${API_BASE_URL}/api/v1/auth/google`} className="block">
            <Button variant="secondary" className="w-full" type="button">
              Continue with Google
            </Button>
          </a>
          <p className="text-center text-xs text-muted">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [status, setStatus] = React.useState<'idle' | 'verifying' | 'ok' | 'error'>(
    token ? 'verifying' : 'idle',
  );
  const [message, setMessage] = React.useState('');

  React.useEffect(() => {
    if (!token) return;
    apiFetch('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then(() => setStatus('ok'))
      .catch((err) => {
        setStatus('error');
        setMessage(err instanceof ApiClientError ? err.message : 'Verification failed');
      });
  }, [token]);

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-4 text-center">
        <h1 className="text-xl font-semibold text-text">Email verification</h1>
        {status === 'verifying' && <p className="text-sm text-muted">Verifying your token...</p>}
        {status === 'ok' && (
          <>
            <p className="text-sm text-success">Your email has been verified.</p>
            <Link to="/login">
              <Button className="w-full">Continue to Sign in</Button>
            </Link>
          </>
        )}
        {status === 'error' && <p role="alert" className="text-sm text-danger">{message}</p>}
        {status === 'idle' && (
          <p className="text-sm text-muted">Open the verification link from your email inbox.</p>
        )}
      </Card>
    </div>
  );
}

export function ForgotPasswordPage() {
  const [sent, setSent] = React.useState(false);
  const form = useForm<z.infer<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    await apiFetch('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    setSent(true);
  });

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Forgot password</h1>
        {sent ? (
          <p className="text-sm text-muted">
            If an account exists for that email, a reset link has been sent (valid for 30 minutes).
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <Input
              label="Account email"
              type="email"
              error={form.formState.errors.email?.message}
              {...form.register('email')}
            />
            <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
              Send reset link
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const token = params.get('token') ?? '';
  const [error, setError] = React.useState<string | null>(null);

  const form = useForm<z.infer<typeof resetPasswordSchema>>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, newPassword: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await apiFetch('/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      notify({ title: 'Password updated', variant: 'success' });
      navigate('/login');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reset password');
    }
  });

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-4">
        <h1 className="text-xl font-semibold text-text">Set a new password</h1>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="New password"
            type="password"
            error={form.formState.errors.newPassword?.message}
            {...form.register('newPassword')}
          />
          <Button type="submit" className="w-full" loading={form.formState.isSubmitting}>
            Reset password
          </Button>
        </form>
      </Card>
    </div>
  );
}
