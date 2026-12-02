import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "motion/react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import { ConfirmDialog, Field, PageHeader } from "../components/ui";

function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="cs-container flex min-h-[calc(100vh-76px)] items-center py-8 sm:py-12">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto grid w-full max-w-[1060px] overflow-hidden rounded-[28px] border border-line bg-white shadow-[0_24px_90px_rgba(18,60,53,.12)] lg:min-h-[650px] lg:grid-cols-[.92fr_1.08fr]"
      >
        <aside className="relative isolate flex min-h-[205px] flex-col justify-between overflow-hidden bg-[#123c35] p-6 text-white sm:min-h-[250px] sm:p-9 lg:min-h-full lg:p-11">
          <img
            src="https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=85"
            alt="Creative team collaborating around a table"
            className="absolute inset-0 -z-20 h-full w-full object-cover"
            loading="eager"
            fetchPriority="high"
          />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-br from-[#0b2924]/95 via-[#123c35]/75 to-[#123c35]/35" />
          <div className="flex items-center gap-3">
            <img src="/brand-mark.svg" alt="" className="h-10 w-10 rounded-xl ring-1 ring-white/20" />
            <span className="font-display text-sm font-extrabold tracking-tight">Campaign<span className="text-emerald-300">Services</span></span>
          </div>
          <div className="relative max-w-md py-8">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-emerald-100 backdrop-blur">
              <Sparkles size={12} /> Your work, in one place
            </p>
            <h2 className="mt-5 font-display text-3xl font-extrabold leading-[1.08] tracking-[-.045em] sm:text-4xl lg:text-[2.8rem]">Good work starts with a clear brief.</h2>
            <p className="mt-4 max-w-sm text-sm leading-7 text-white/75">A focused space to request services, approve work and keep every project moving.</p>
          </div>
          <div className="hidden items-center gap-2 text-xs font-medium text-white/75 sm:flex">
            <ShieldCheck size={15} className="text-emerald-300" /> Private workspace · Clear approvals · Secure delivery
          </div>
        </aside>
        <section className="flex items-center px-6 py-9 sm:px-10 sm:py-12 lg:px-14">
          <div className="mx-auto w-full max-w-[420px]">
            <Link to="/" className="mb-8 inline-flex items-center gap-2 text-xs font-semibold text-muted transition hover:text-brand-700">
              <ArrowRight size={14} className="rotate-180" /> Back to website
            </Link>
            <div className="mb-7">
              <p className="cs-eyebrow">Client workspace</p>
              <h1 className="mt-2 font-display text-3xl font-extrabold tracking-[-.045em] text-[#123c35]">{title}</h1>
              <p className="mt-2 text-sm leading-6 text-muted">{description}</p>
            </div>
            {children}
            <div className="mt-8 flex items-center justify-center gap-2 border-t border-line pt-5 text-[11px] font-medium text-muted">
              <LockKeyhole size={13} className="text-brand-600" /> Protected sign-in · Your details stay private
            </div>
          </div>
        </section>
      </motion.div>
    </div>
  );
}

const loginSchema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type LoginValues = z.infer<typeof loginSchema>;

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<z.input<typeof loginSchema>, unknown, z.output<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const mutation = useApiMutation<AuthUserResult, LoginValues>(
    (values) => login(values.email, values.password),
    {
      onSuccess: (user) => {
        const from = (location.state as { from?: string } | null)?.from;
        toast.push(`Welcome back, ${user.name}.`);
        navigate(from && from !== "/login" ? from : user.role === "client" ? "/client/dashboard" : "/admin/dashboard", { replace: true });
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  return (
    <AuthCard title="Welcome back" description="Sign in to access your client portal or operations workspace.">
      <form className="mt-7 space-y-5" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Field label="Email address" error={form.formState.errors.email?.message}>
          <input className="cs-input min-h-12" type="email" autoComplete="email" placeholder="you@company.com" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <div className="relative">
            <input className="cs-input min-h-12 pr-12" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" {...form.register("password")} />
            <button type="button" className="absolute inset-y-0 right-2 flex w-9 items-center justify-center rounded-lg text-muted transition hover:bg-brand-50 hover:text-brand-700" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end -mt-1">
          <Link to="/reset-password" className="text-xs font-semibold text-brand-700 hover:text-brand-900">Forgot password?</Link>
        </div>
        <button className="cs-btn-primary group min-h-12 w-full justify-center rounded-xl text-sm" type="submit" aria-label="Sign in" disabled={mutation.isPending}>
          {mutation.isPending ? "Signing in…" : "Sign in securely"}
          {!mutation.isPending && <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">New to Campaign Services? <Link className="font-bold text-brand-700 hover:underline" to="/register">Create an account</Link></p>
    </AuthCard>
  );
}
type AuthUserResult = { id: number; name: string; email: string; role: string };

const passwordSchema = z.string()
  .min(12, "Use at least 12 characters")
  .max(128, "Password must be 128 characters or fewer")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "Password must be 72 UTF-8 bytes or fewer");

const registerSchema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  email: z.string().email("Enter a valid email"),
  password: passwordSchema,
});
type RegisterValues = z.infer<typeof registerSchema>;

export function Register() {
  const navigate = useNavigate();
  const toast = useToast();
  const form = useForm<z.input<typeof registerSchema>, unknown, z.output<typeof registerSchema>>({ resolver: zodResolver(registerSchema), defaultValues: { name: "", email: "", password: "" } });
  const mutation = useApiMutation<{ id: number; email: string; role: string }, RegisterValues>(
    (values) => api.post("/auth/register", values),
    {
      onSuccess: () => {
        toast.push("Account created. Sign in to continue.");
        navigate("/login");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  return (
    <AuthCard title="Create your account" description="A dedicated place to request services, track projects and receive your finished work.">
      <form className="mt-7 space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Field label="Full name" error={form.formState.errors.name?.message}>
          <input className="cs-input min-h-12" autoComplete="name" placeholder="Your name" {...form.register("name")} />
        </Field>
        <Field label="Email address" error={form.formState.errors.email?.message}>
          <input className="cs-input min-h-12" type="email" autoComplete="email" placeholder="you@company.com" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message} hint="Use at least 12 characters.">
          <input className="cs-input min-h-12" type="password" autoComplete="new-password" placeholder="Create a strong password" {...form.register("password")} />
        </Field>
        <button className="cs-btn-primary min-h-12 w-full justify-center" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Creating account…" : "Create account"} <ArrowRight size={16} />
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">Already have an account? <Link className="font-bold text-brand-700" to="/login">Sign in</Link></p>
    </AuthCard>
  );
}

const requestSchema = z.object({ email: z.string().email("Enter a valid email") });
const resetSchema = z.object({ token: z.string().min(1, "Enter the reset token"), new_password: passwordSchema });

export function ResetPassword() {
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fragmentToken = new URLSearchParams(location.hash.replace(/^#/, "")).get("token") || "";
  const resetToken = fragmentToken || search.get("token") || "";
  const [mode, setMode] = useState<"request" | "reset">(resetToken ? "reset" : "request");
  useEffect(() => {
    if (location.hash) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    }
  }, [location.hash, location.pathname, location.search, navigate]);
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const requestForm = useForm<z.input<typeof requestSchema>, unknown, z.output<typeof requestSchema>>({
    resolver: zodResolver(requestSchema),
    defaultValues: { email: search.get("email") || "" },
  });
  const resetForm = useForm<z.input<typeof resetSchema>, unknown, z.output<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: resetToken, new_password: "" },
  });
  const requestMutation = useApiMutation<{ message: string }, z.infer<typeof requestSchema>>(
    (values) => api.post("/auth/request-password-reset", { email: values.email }),
    {
      onSuccess: (result) => {
        toast.push(result.message || "If the account exists, a reset link has been issued.");
        setConfirm(false);
      },
      onError: (error) => {
        toast.push(errorMessage(error), "error");
        setConfirm(false);
      },
    },
  );
  const resetMutation = useApiMutation<{ message: string }, z.infer<typeof resetSchema>>(
    (values) => api.post("/auth/reset-password", { token: values.token, new_password: values.new_password }),
    {
      onSuccess: (result) => {
        toast.push(result.message || "Password updated.");
        setMode("request");
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <div className="cs-container py-12">
      <PageHeader eyebrow="Account" title="Reset your password" />
      <AuthCard title={mode === "request" ? "Request a reset link" : "Choose a new password"} description={mode === "request" ? "If email delivery is configured and the account exists, a secure reset link will be sent to its registered address." : "Choose a new password for your account."}>
        {mode === "request" ? (
          <form className="mt-6 space-y-4" onSubmit={requestForm.handleSubmit(() => setConfirm(true))}>
            <Field label="Email" error={requestForm.formState.errors.email?.message}>
              <input className="cs-input" type="email" {...requestForm.register("email")} />
            </Field>
            <button className="cs-btn-primary w-full" type="submit">Request reset link</button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={resetForm.handleSubmit((values) => resetMutation.mutate(values))}>
            <Field label="Reset token" error={resetForm.formState.errors.token?.message}>
              <input className="cs-input" {...resetForm.register("token")} />
            </Field>
            <Field label="New password" error={resetForm.formState.errors.new_password?.message} hint="At least 12 characters.">
              <input className="cs-input" type="password" autoComplete="new-password" {...resetForm.register("new_password")} />
            </Field>
            <button className="cs-btn-primary w-full" type="submit" disabled={resetMutation.isPending}>Update password</button>
          </form>
        )}
        <p className="mt-5 text-sm"><Link className="font-semibold text-brand-600" to="/login">Back to sign in</Link></p>
        <ConfirmDialog
          open={confirm}
          title="Request a password reset?"
          description="If the account exists and email delivery is configured, the server will send a secure reset link. Your password will not change yet."
          confirmLabel="Request link"
          busy={requestMutation.isPending}
          onClose={() => setConfirm(false)}
          onConfirm={() => requestMutation.mutate(requestForm.getValues())}
        />
      </AuthCard>
    </div>
  );
}

const verifySchema = z.object({ token: z.string().min(1, "Enter the verification token") });

export function VerifyEmail() {
  const [search] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fragmentToken = new URLSearchParams(location.hash.replace(/^#/, "")).get("token") || "";
  const verificationToken = fragmentToken || search.get("token") || "";
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (location.hash) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    }
  }, [location.hash, location.pathname, location.search, navigate]);
  const form = useForm<z.input<typeof verifySchema>, unknown, z.output<typeof verifySchema>>({ resolver: zodResolver(verifySchema), defaultValues: { token: verificationToken } });
  const verify = useApiMutation<{ email_verified: boolean }, z.infer<typeof verifySchema>>(
    (values) => api.post("/auth/verify-email", { token: values.token }),
    {
      onSuccess: () => toast.push("Email verified."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const request = useApiMutation<{ message: string; token?: string }, void>(
    () => api.post("/auth/request-email-verification"),
    {
      onSuccess: (result) => {
        toast.push(result.token ? `Verification token issued: ${result.token}` : result.message);
        setConfirm(false);
      },
      onError: (error) => {
        toast.push(errorMessage(error), "error");
        setConfirm(false);
      },
    },
  );
  return (
    <div className="cs-container py-12">
      <PageHeader eyebrow="Account" title="Verify your email" description="Open the verification link sent to your registered address, or paste its token below." />
      <AuthCard title="Email verification" description="Use the secure verification link from your email. You can also paste the token below.">
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => verify.mutate(values))}>
          <Field label="Verification token" error={form.formState.errors.token?.message}>
            <input className="cs-input" {...form.register("token")} />
          </Field>
          <button className="cs-btn-primary w-full" type="submit" disabled={verify.isPending}>Verify email</button>
        </form>
        <button className="cs-btn-secondary mt-4 w-full" type="button" disabled={request.isPending} onClick={() => setConfirm(true)}>
          {request.isPending ? "Sending…" : "Request a new verification link"}
        </button>
        <ConfirmDialog
          open={confirm}
          title="Request a verification token?"
          description="A new verification link will be sent to your registered email address."
          confirmLabel="Request link"
          busy={request.isPending}
          onClose={() => setConfirm(false)}
          onConfirm={() => request.mutate()}
        />
      </AuthCard>
    </div>
  );
}