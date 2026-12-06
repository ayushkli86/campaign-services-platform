import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "motion/react";
import { ArrowRight, CheckCircle2, Eye, EyeOff, LockKeyhole, ShieldCheck, Sparkles, LoaderCircle } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import { usePageMeta } from "../lib/pageMeta";
import { ConfirmDialog, Field, PageHeader } from "../components/ui";

function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f7f8f5] lg:grid lg:min-h-[100svh] lg:grid-cols-[1.12fr_.88fr]">
      <aside className="relative isolate flex min-h-[340px] flex-col overflow-hidden bg-[#082d25] px-6 pb-8 pt-7 text-white sm:px-10 sm:pb-10 lg:min-h-screen lg:px-14 lg:py-10 xl:px-[7vw]">
        <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_76%_22%,rgba(45,190,130,.27),transparent_34%),radial-gradient(ellipse_at_10%_90%,rgba(16,130,91,.22),transparent_38%),linear-gradient(145deg,#0b392e_0%,#06251f_72%,#041c18_100%)]" />
        <div aria-hidden className="absolute -right-36 top-24 -z-10 h-[34rem] w-[34rem] rounded-full border border-emerald-100/10" />
        <div aria-hidden className="absolute -right-20 top-40 -z-10 h-[25rem] w-[25rem] rounded-full border border-emerald-100/10" />
        <div aria-hidden className="absolute -bottom-40 left-1/4 -z-10 h-[28rem] w-[28rem] rounded-full bg-emerald-400/10 blur-[100px]" />

        <Link to="/" className="relative z-10 flex w-fit items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300">
          <img src="/brand-mark.svg" alt="Communication Portal" className="h-11 w-11 rounded-xl ring-1 ring-white/20" />
          <span className="font-display text-[15px] font-extrabold tracking-tight">Communication<span className="text-emerald-300">Portal</span><span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[.22em] text-emerald-100/55">Campaign operations platform</span></span>
        </Link>

        <div className="relative z-10 my-auto max-w-[650px] py-10 lg:py-16">
          <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .65, ease: [0.22, 1, .36, 1] }}>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-emerald-200/[.08] px-3.5 py-2 text-[10px] font-bold uppercase tracking-[.2em] text-emerald-100"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_12px_#6ee7b7]" /> One workspace. Every campaign.</div>
            <h2 className="max-w-[620px] font-display text-[clamp(2.8rem,5.3vw,5.3rem)] font-extrabold leading-[.98] tracking-[-.065em]">Big ideas deserve <span className="text-emerald-300">better execution.</span></h2>
            <p className="mt-6 max-w-[440px] text-sm leading-7 text-emerald-50/70 sm:text-base">Bring your campaign services, creative requests and project updates together. Your team stays aligned, and your work keeps moving.</p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 30, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: .75, delay: .2, ease: [0.22, 1, .36, 1] }} className="relative mt-9 max-w-[570px] rounded-[22px] border border-white/15 bg-white/[.09] p-4 shadow-[0_30px_90px_rgba(0,0,0,.28)] backdrop-blur-xl sm:mt-12 sm:p-5">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div><p className="text-[10px] font-semibold uppercase tracking-[.17em] text-emerald-100/55">Workspace preview</p><p className="mt-1 text-sm font-bold text-white">Campaign overview</p></div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-300/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Live workspace</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 py-4 sm:gap-3">
              {[{n:"01",l:"Campaigns"},{n:"08",l:"In progress"},{n:"24/7",l:"Visibility"}].map((item) => <div key={item.l} className="rounded-xl border border-white/10 bg-black/10 px-3 py-3"><p className="font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">{item.n}</p><p className="mt-1 text-[9px] font-medium text-emerald-100/55 sm:text-[10px]">{item.l}</p></div>)}
            </div>
            <div className="space-y-3 rounded-xl border border-white/10 bg-[#06251f]/60 p-3.5">
              <div className="flex items-center justify-between"><span className="text-[11px] font-semibold text-white/90">Current project</span><span className="text-[9px] font-semibold text-emerald-300">IN PROGRESS</span></div>
              <div className="flex items-center gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-300/15 text-emerald-200"><Sparkles size={16}/></div><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-white">Public awareness campaign</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[72%] rounded-full bg-gradient-to-r from-emerald-400 to-lime-300" /></div></div><span className="text-[10px] font-bold text-emerald-200">72%</span></div>
            </div>
            <div className="pointer-events-none absolute -right-5 -top-5 hidden h-16 w-16 rounded-2xl border border-emerald-200/20 bg-emerald-300/10 backdrop-blur-md sm:block" />
          </motion.div>
        </div>
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[10px] font-medium tracking-wide text-emerald-50/50"><span>BUILT FOR CAMPAIGNS THAT MATTER</span><span className="inline-flex items-center gap-2"><ShieldCheck size={13} className="text-emerald-300"/> Secure client workspace</span></div>
      </aside>

      <section className="relative flex min-h-[560px] items-center justify-center px-6 py-12 sm:px-12 lg:min-h-screen lg:px-12 xl:px-[6vw]">
        <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-80 w-80 rounded-full bg-emerald-100/50 blur-[90px]" />
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6, delay: .12 }} className="relative w-full max-w-[410px]">
          <Link to="/" className="mb-12 inline-flex items-center gap-2 text-xs font-semibold text-[#66736d] transition hover:text-[#087451] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><ArrowRight size={14} className="rotate-180" /> Back to website</Link>
          <div className="mb-8">
            <p className="mb-3 text-[10px] font-extrabold uppercase tracking-[.22em] text-[#16835e]">YOUR CAMPAIGN WORKSPACE</p>
            <h1 className="font-display text-[2.65rem] font-extrabold leading-[1.04] tracking-[-.06em] text-[#142f27]">{title}</h1>
            <p className="mt-3 max-w-sm text-sm leading-6 text-[#78837d]">{description}</p>
          </div>
          {children}
          <div className="mt-9 flex items-center justify-center gap-2 border-t border-[#e5ebe6] pt-5 text-[10px] font-medium tracking-wide text-[#8a958e]"><LockKeyhole size={12} className="text-[#16835e]" /> ENCRYPTED ACCESS <span className="text-[#c1cbc4]">·</span> YOUR DETAILS STAY PRIVATE</div>
        </motion.div>
      </section>
    </main>
  );
}

const loginSchema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });
type LoginValues = z.infer<typeof loginSchema>;

export function Login() {
  usePageMeta("Sign in", "Access your client portal or operations workspace.");
  const { login, ready } = useAuth();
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
      {!ready ? (
        <div role="status" aria-label="Preparing sign-in form" className="mt-7 space-y-5">
          <span className="sr-only">Checking your session…</span>
          <div className="space-y-2"><div className="cs-skeleton h-3 w-24 rounded" /><div className="cs-skeleton h-12 w-full rounded-xl" /></div>
          <div className="space-y-2"><div className="cs-skeleton h-3 w-16 rounded" /><div className="cs-skeleton h-12 w-full rounded-xl" /></div>
          <div className="cs-skeleton h-12 w-full rounded-xl" />
        </div>
      ) : (
        <motion.form
          initial="hidden"
          animate="visible"
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08, delayChildren: 0.08 } } }}
          className="mt-7 space-y-5"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
          <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
            <Field label="Email address" error={form.formState.errors.email?.message}>
              <input className="cs-input min-h-12" type="email" autoComplete="email" placeholder="you@company.com" aria-invalid={!!form.formState.errors.email} {...form.register("email")} />
            </Field>
          </motion.div>
          <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
            <Field label="Password" error={form.formState.errors.password?.message}>
              <div className="relative">
                <input className="cs-input min-h-12 pr-12" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" aria-invalid={!!form.formState.errors.password} {...form.register("password")} />
                <button type="button" className="absolute inset-y-0 right-2 flex w-9 items-center justify-center rounded-lg text-muted transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Field>
          </motion.div>
          <motion.div variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }} className="flex justify-end -mt-1">
            <Link to="/reset-password" className="text-xs font-semibold text-brand-700 transition-colors hover:text-brand-900">Forgot password?</Link>
          </motion.div>
          <motion.div variants={{ hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}>
            <button className="cs-btn-primary group min-h-12 w-full justify-center rounded-xl text-sm disabled:translate-y-0" type="submit" aria-label="Sign in" disabled={mutation.isPending}>
              {mutation.isPending ? <><LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> Signing in…</> : <>Sign in securely <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" /></>}
            </button>
          </motion.div>
        </motion.form>
      )}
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
  usePageMeta("Create an account", "Access your client portal or operations workspace.");
  const navigate = useNavigate();
  const toast = useToast();
  const [showPassword, setShowPassword] = useState(false);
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
        <Field label="Password" error={form.formState.errors.password?.message} hint="At least 12 characters. Maximum 72 UTF-8 bytes.">
          <div className="relative">
            <input className="cs-input min-h-12 pr-12" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Create a strong password" {...form.register("password")} />
            <button type="button" className="absolute inset-y-0 right-2 flex w-9 items-center justify-center rounded-lg text-muted transition hover:bg-brand-50 hover:text-brand-700" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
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
  usePageMeta("Reset password", "Access your client portal or operations workspace.");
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
  usePageMeta("Verify email", "Access your client portal or operations workspace.");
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