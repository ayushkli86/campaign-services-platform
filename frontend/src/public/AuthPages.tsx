import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Eye, EyeOff, FileText, FolderKanban, LockKeyhole, Mail, MessageSquare, Receipt, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import { usePageMeta } from "../lib/pageMeta";
import { ConfirmDialog, Field } from "../components/ui";
import { Button, Input } from "../components/ui-lib";

function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-[#f6f7f4] md:grid md:min-h-[100svh] md:grid-cols-[1.04fr_0.96fr]">
      {/* Left brand panel */}
      <aside className="relative isolate flex min-h-[250px] flex-col overflow-hidden bg-[#0a2f28] px-6 pb-4 pt-5 text-white sm:px-10 sm:pb-8 md:min-h-[100svh] md:px-7 md:py-8 lg:px-12 lg:py-10 xl:px-[5.5vw]">
        {/* Background image + gradients */}
        <div aria-hidden className="absolute inset-0 -z-20">
          <img
            src="/tech-hero.jpg"
            alt=""
            className="h-full w-full object-cover opacity-[0.22]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(155deg,rgba(8,45,38,.92)_0%,rgba(6,37,31,.88)_48%,rgba(4,28,24,.94)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_16%,rgba(52,211,153,.28),transparent_38%),radial-gradient(ellipse_at_12%_90%,rgba(16,130,91,.22),transparent_42%)]" />
        </div>

        {/* Soft floating orbs */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -right-24 top-20 -z-10 h-72 w-72 rounded-full bg-emerald-400/15 blur-3xl"
          animate={reduceMotion ? undefined : { y: [0, 18, 0], opacity: [0.35, 0.55, 0.35] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -left-16 bottom-24 -z-10 h-56 w-56 rounded-full bg-lime-300/10 blur-3xl"
          animate={reduceMotion ? undefined : { y: [0, -14, 0], opacity: [0.25, 0.45, 0.25] }}
          transition={{ duration: 11, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        />

        {/* Brand mark with subtle pulse ring */}
        <Link
          to="/"
          className="relative z-10 flex w-fit items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          <span className="relative">
            <motion.span
              aria-hidden
              className="absolute -inset-1 rounded-[1.05rem] bg-emerald-300/25"
              animate={reduceMotion ? undefined : { scale: [1, 1.08, 1], opacity: [0.35, 0.15, 0.35] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
            />
            <motion.img
              src="/brand-mark.svg"
              alt=""
              aria-hidden
              className="relative h-11 w-11 rounded-xl ring-1 ring-white/25 shadow-[0_8px_24px_rgba(0,0,0,.25)]"
              initial={reduceMotion ? false : { rotate: -8, scale: 0.9, opacity: 0 }}
              animate={reduceMotion ? undefined : { rotate: 0, scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
              whileHover={reduceMotion ? undefined : { rotate: -6, scale: 1.05 }}
            />
          </span>
          <span className="font-display text-[15px] font-extrabold tracking-tight">
            Communication<span className="text-emerald-300">Portal</span>
            <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[.2em] text-emerald-100/55">
              Campaign operations platform
            </span>
          </span>
        </Link>

        <div className="relative z-10 my-0 max-w-[580px] py-5 md:my-auto md:py-8 lg:py-12">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-200/20 bg-emerald-200/[.1] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.18em] text-emerald-100 backdrop-blur-sm">
              <span className="relative flex h-1.5 w-1.5">
                <span className={`absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-60 ${reduceMotion ? "" : "animate-ping"}`} />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-300" />
              </span>
              One place for every request
            </div>
            <h2 className="max-w-[520px] font-display text-[clamp(2rem,4.2vw,4rem)] font-extrabold leading-[1.02] tracking-[-.06em] sm:text-[clamp(2.25rem,4.2vw,4rem)]">
              Sign in. See status.
              <span className="block text-emerald-300">Get work done.</span>
            </h2>
            <p className="mt-3 hidden max-w-[400px] text-sm leading-6 text-emerald-50/75 sm:mt-5 sm:block sm:leading-7 sm:text-[15px]">
              Track requests, review quotations, and collect deliverables without chasing updates across chats and email.
            </p>
          </motion.div>

          {/* Benefit cards with icons */}
          <motion.ul
            initial={reduceMotion ? false : "hidden"}
            animate={reduceMotion ? undefined : "visible"}
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: 0.1, delayChildren: 0.18 } },
            }}
            className="mt-5 hidden gap-2 sm:mt-8 sm:grid sm:gap-2.5 md:mt-7 lg:mt-10"
          >
            {[
              { icon: FolderKanban, title: "Live project status", body: "Know what is in progress, waiting on you, or ready to review." },
              { icon: FileText, title: "Quotations & invoices", body: "Accept quotes and settle invoices from the same workspace." },
              { icon: MessageSquare, title: "Messages in context", body: "Discuss each request without losing the thread." },
              { icon: ShieldCheck, title: "Secure client access", body: "Your files and messages stay private to your account." },
            ].map(({ icon: Icon, title: itemTitle, body }) => (
              <motion.li
                key={itemTitle}
                variants={{
                  hidden: { opacity: 0, x: -14 },
                  visible: { opacity: 1, x: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } },
                }}
                className="flex gap-3 rounded-2xl border border-white/10 bg-white/[.07] px-3.5 py-2.5 backdrop-blur-md transition hover:border-emerald-200/25 hover:bg-white/[.1] sm:gap-3.5 sm:px-4 sm:py-3 [&:nth-child(n+3)]:hidden sm:[&:nth-child(n+3)]:flex"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-300/15 text-emerald-200 ring-1 ring-emerald-200/15">
                  <Icon size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white">{itemTitle}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-emerald-50/60">{body}</span>
                </span>
              </motion.li>
            ))}
          </motion.ul>

          {/* Mini image strip */}
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.45 }}
            className="mt-8 hidden gap-2.5 lg:flex"
          >
            {[
              "/images/photo-1561070791-2526d30994b5.jpg",
              "/images/photo-1574717024653-61fd2cf4d44d.jpg",
              "/images/photo-1521737711867-e3b97375f902.jpg",
              "/images/photo-1552664730-d307ca884978.jpg",
            ].map((src, index) => (
              <motion.div
                key={src}
                className="relative h-16 flex-1 overflow-hidden rounded-xl border border-white/15 shadow-[0_10px_30px_rgba(0,0,0,.25)]"
                whileHover={reduceMotion ? undefined : { y: -4, scale: 1.03 }}
                transition={{ type: "spring", stiffness: 320, damping: 20 }}
                style={{ rotate: index % 2 === 0 ? -1.5 : 1.5 }}
              >
                <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06251f]/55 to-transparent" />
              </motion.div>
            ))}
          </motion.div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-[9px] font-medium tracking-wide text-emerald-50/55 sm:pt-5 sm:text-[10px]">
          <span className="inline-flex items-center gap-2">
            <Sparkles size={12} className="text-emerald-300" />
            BUILT FOR CAMPAIGNS THAT MATTER
          </span>
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole size={12} className="text-emerald-300" /> Encrypted access
          </span>
        </div>
      </aside>

      {/* Right form panel */}
      <section className="relative flex min-h-[520px] items-center justify-center px-4 py-8 sm:px-8 sm:py-10 md:min-h-[100svh] md:px-7 md:py-12 lg:px-10 xl:px-[4.5vw]">
        <div aria-hidden className="pointer-events-none absolute right-0 top-0 h-72 w-72 rounded-full bg-emerald-100/45 blur-[80px]" />
        <div aria-hidden className="pointer-events-none absolute bottom-10 left-8 h-48 w-48 rounded-full bg-lime-100/30 blur-[70px]" />

        {/* Decorative floating icons */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute right-10 top-24 hidden h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200/60 bg-white/80 text-brand-600 shadow-sm lg:flex"
          animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
        >
          <Receipt size={18} />
        </motion.div>
        <motion.div
          aria-hidden
          className="pointer-events-none absolute bottom-28 left-8 hidden h-11 w-11 items-center justify-center rounded-2xl border border-emerald-200/50 bg-white/75 text-brand-600 shadow-sm lg:flex"
          animate={reduceMotion ? undefined : { y: [0, 10, 0] }}
          transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut", delay: 0.8 }}
        >
          <FolderKanban size={17} />
        </motion.div>

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.08 }}
          className="relative w-full max-w-[520px] rounded-[1.75rem] border border-white/80 bg-white/85 p-5 shadow-[0_24px_80px_rgba(16,65,49,.10)] backdrop-blur-xl sm:p-7 lg:rounded-[2rem] lg:p-9"
        >
          <div className="mb-7 flex items-center justify-between gap-3 sm:mb-8">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#66736d] transition hover:text-[#087451] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <ArrowRight size={14} className="rotate-180" /> Back to website
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/90 px-3 py-1.5 text-[10px] font-bold text-emerald-800">
              <ShieldCheck size={12} className="text-emerald-600" /> Secure access
            </span>
          </div>

          <div className="mb-6 sm:mb-7">
            <p className="mb-2.5 text-[10px] font-extrabold uppercase tracking-[.2em] text-[#16835e]">Account access</p>
            <h1 className="font-display text-[2.25rem] font-extrabold leading-[1.05] tracking-[-.055em] text-[#142f27] sm:text-[2.65rem]">
              {title}
            </h1>
            <p className="mt-3 max-w-sm text-sm leading-6 text-[#78837d]">{description}</p>
          </div>

          {children}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t border-[#e4ebe5] pt-5 text-center text-[9px] font-semibold tracking-[.08em] text-[#8a958e] sm:text-[10px]">
            <LockKeyhole size={12} className="text-[#16835e]" />
            ENCRYPTED ACCESS
            <span className="text-[#c1cbc4]">·</span>
            YOUR DETAILS STAY PRIVATE
          </div>
        </motion.div>
      </section>
    </div>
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
  const reduceMotion = useReducedMotion();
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
    <AuthCard title="Welcome back" description="Use your work email to open the client portal or operations workspace.">
      {!ready ? (
        <div role="status" aria-label="Preparing sign-in form" className="mt-7 space-y-5">
          <span className="sr-only">Checking your session…</span>
          <div className="space-y-2"><div className="cs-skeleton h-3 w-24 rounded" /><div className="cs-skeleton h-12 w-full rounded-xl" /></div>
          <div className="space-y-2"><div className="cs-skeleton h-3 w-16 rounded" /><div className="cs-skeleton h-12 w-full rounded-xl" /></div>
          <div className="cs-skeleton h-12 w-full rounded-xl" />
        </div>
      ) : (
        <motion.form
          initial={reduceMotion ? false : "hidden"}
          animate={reduceMotion ? undefined : "visible"}
          variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.08, delayChildren: 0.08 } } }}
          className="mt-7 space-y-5"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
        >
          <motion.div variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
            <Field label="Email address" error={form.formState.errors.email?.message}>
              <Input
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                aria-invalid={!!form.formState.errors.email}
                startIcon={<Mail size={16} aria-hidden />}
                className="min-h-[56px] rounded-2xl border-[#dce9e1] bg-[#f7fbf8] text-[15px] shadow-[0_2px_8px_rgba(16,65,49,.035)] focus-visible:border-emerald-500 focus-visible:ring-4 focus-visible:ring-emerald-500/10"
                {...form.register("email")}
              />
            </Field>
          </motion.div>
          <motion.div variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}>
            <Field label="Password" error={form.formState.errors.password?.message}>
              <Input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                aria-invalid={!!form.formState.errors.password}
                startIcon={<LockKeyhole size={16} aria-hidden />}
                className="min-h-[56px] rounded-2xl border-[#dce9e1] bg-[#f7fbf8] text-[15px] shadow-[0_2px_8px_rgba(16,65,49,.035)] focus-visible:border-emerald-500 focus-visible:ring-4 focus-visible:ring-emerald-500/10"
                endIcon={
                  <button
                    type="button"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                }
                {...form.register("password")}
              />
            </Field>
          </motion.div>
          <motion.div variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }} className="-mt-1 flex justify-end">
            <Link to="/reset-password" className="text-xs font-semibold text-brand-700 transition-colors hover:text-brand-900">
              Forgot password?
            </Link>
          </motion.div>
          <motion.div variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 8 }, visible: { opacity: 1, y: 0 } }}>
            <Button
              type="submit"
              variant="primary"
              size="xl"
              loading={mutation.isPending}
              className="group min-h-[56px] rounded-2xl bg-[#087451] text-[15px] shadow-[0_12px_28px_rgba(8,116,81,.20)] hover:bg-[#066447] hover:shadow-[0_16px_34px_rgba(8,116,81,.24)]"
            >
              {mutation.isPending ? "Signing in…" : (
                <>
                  Continue
                  <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                </>
              )}
            </Button>
          </motion.div>
        </motion.form>
      )}
      <p className="mt-7 text-center text-sm text-muted">New here? <Link className="font-bold text-brand-700 hover:underline" to="/register">Create a client account</Link></p>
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
      <form className="mt-7 space-y-5" noValidate onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Field label="Full name" error={form.formState.errors.name?.message}>
          <Input autoComplete="name" placeholder="Your name" aria-invalid={!!form.formState.errors.name} startIcon={<UserRound size={16} aria-hidden />} {...form.register("name")} />
        </Field>
        <Field label="Email address" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" placeholder="you@company.com" aria-invalid={!!form.formState.errors.email} startIcon={<Mail size={16} aria-hidden />} {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message} hint="At least 12 characters. Maximum 72 UTF-8 bytes.">
          <Input type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Create a strong password" aria-invalid={!!form.formState.errors.password} startIcon={<LockKeyhole size={16} aria-hidden />} endIcon={<button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>} {...form.register("password")} />
        </Field>
        <Button type="submit" variant="primary" size="xl" loading={mutation.isPending} className="shadow-[0_10px_28px_rgba(8,116,81,.18)]">
          {mutation.isPending ? "Creating account…" : (<>Create account <ArrowRight size={16} /></>)}
        </Button>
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
    <>
      <AuthCard title={mode === "request" ? "Request a reset link" : "Choose a new password"} description={mode === "request" ? "If email delivery is configured and the account exists, a secure reset link will be sent to its registered address." : "Choose a new password for your account."}>
        {mode === "request" ? (
          <form className="mt-6 space-y-4" onSubmit={requestForm.handleSubmit(() => setConfirm(true))}>
            <Field label="Email" error={requestForm.formState.errors.email?.message}>
              <Input type="email" autoComplete="email" startIcon={<Mail size={16} aria-hidden />} aria-invalid={!!requestForm.formState.errors.email} {...requestForm.register("email")} />
            </Field>
            <Button type="submit" variant="primary" size="xl">Request reset link</Button>
          </form>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={resetForm.handleSubmit((values) => resetMutation.mutate(values))}>
            <Field label="Reset token" error={resetForm.formState.errors.token?.message}>
              <Input aria-invalid={!!resetForm.formState.errors.token} {...resetForm.register("token")} />
            </Field>
            <Field label="New password" error={resetForm.formState.errors.new_password?.message} hint="At least 12 characters.">
              <Input type="password" autoComplete="new-password" startIcon={<LockKeyhole size={16} aria-hidden />} aria-invalid={!!resetForm.formState.errors.new_password} {...resetForm.register("new_password")} />
            </Field>
            <Button type="submit" variant="primary" size="xl" loading={resetMutation.isPending}>Update password</Button>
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
    </>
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
    <>
      <AuthCard title="Email verification" description="Use the secure verification link from your email. You can also paste the token below.">
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => verify.mutate(values))}>
          <Field label="Verification token" error={form.formState.errors.token?.message}>
            <Input aria-invalid={!!form.formState.errors.token} {...form.register("token")} />
          </Field>
          <Button type="submit" variant="primary" size="xl" loading={verify.isPending}>Verify email</Button>
        </form>
        <Button variant="secondary" size="lg" className="mt-4 w-full" type="button" disabled={request.isPending} onClick={() => setConfirm(true)}>
          {request.isPending ? "Sending…" : "Request a new verification link"}
        </Button>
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
    </>
  );
}