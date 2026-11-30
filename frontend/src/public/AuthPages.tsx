import { useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import { ConfirmDialog, Field, PageHeader } from "../components/ui";

function AuthCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <div className="cs-panel p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{description}</p>
        {children}
      </div>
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
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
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
    <AuthCard title="Sign in" description="Access the client portal or operations workspace.">
      <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className="cs-input" type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <input className="cs-input" type="password" autoComplete="current-password" {...form.register("password")} />
        </Field>
        <button className="cs-btn-primary w-full" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm text-brand-600">
        <Link to="/register">Create an account</Link>
        <Link to="/reset-password">Reset password</Link>
      </div>
    </AuthCard>
  );
}
type AuthUserResult = { id: number; name: string; email: string; role: string };

const registerSchema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(12, "Use at least 12 characters").max(128),
});
type RegisterValues = z.infer<typeof registerSchema>;

export function Register() {
  const navigate = useNavigate();
  const toast = useToast();
  const form = useForm<RegisterValues>({ resolver: zodResolver(registerSchema), defaultValues: { name: "", email: "", password: "" } });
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
    <AuthCard title="Create a client account" description="Request services, track projects and collect deliverables.">
      <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <Field label="Name" error={form.formState.errors.name?.message}>
          <input className="cs-input" autoComplete="name" {...form.register("name")} />
        </Field>
        <Field label="Email" error={form.formState.errors.email?.message}>
          <input className="cs-input" type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message} hint="At least 12 characters.">
          <input className="cs-input" type="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        <button className="cs-btn-primary w-full" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Creating account…" : "Create account"}
        </button>
      </form>
      <p className="mt-5 text-sm text-muted">Already registered? <Link className="font-semibold text-brand-600" to="/login">Sign in</Link></p>
    </AuthCard>
  );
}

const requestSchema = z.object({ email: z.string().email("Enter a valid email") });
const resetSchema = z.object({ token: z.string().min(1, "Enter the reset token"), new_password: z.string().min(12, "Use at least 12 characters") });

export function ResetPassword() {
  const [search] = useSearchParams();
  const [mode, setMode] = useState<"request" | "reset">(search.get("token") ? "reset" : "request");
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const requestForm = useForm<z.infer<typeof requestSchema>>({
    resolver: zodResolver(requestSchema),
    defaultValues: { email: search.get("email") || "" },
  });
  const resetForm = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { token: search.get("token") || "", new_password: "" },
  });
  const requestMutation = useApiMutation<{ message: string }, z.infer<typeof requestSchema>>(
    (values) => api.post("/auth/request-password-reset", {}, { email: values.email }),
    {
      onSuccess: (result) => toast.push(result.message || "If the account exists, a reset link has been issued."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const resetMutation = useApiMutation<{ message: string }, z.infer<typeof resetSchema>>(
    (values) => api.post("/auth/reset-password", {}, { token: values.token, new_password: values.new_password }),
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
      <AuthCard title={mode === "request" ? "Request a reset link" : "Choose a new password"} description={mode === "request" ? "A reset token is issued by the server. Delivery depends on server configuration." : "Enter the token you received and a new password."}>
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
          description="This asks the server to issue a reset token for the account. It does not change your password."
          confirmLabel="Request link"
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            const values = requestForm.getValues();
            setConfirm(false);
            requestMutation.mutate(values);
          }}
        />
      </AuthCard>
    </div>
  );
}

const verifySchema = z.object({ token: z.string().min(1, "Enter the verification token") });

export function VerifyEmail() {
  const [search] = useSearchParams();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const form = useForm<z.infer<typeof verifySchema>>({ resolver: zodResolver(verifySchema), defaultValues: { token: search.get("token") || "" } });
  const verify = useApiMutation<{ email_verified: boolean }, z.infer<typeof verifySchema>>(
    (values) => api.post("/auth/verify-email", {}, { token: values.token }),
    {
      onSuccess: () => toast.push("Email verified."),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  const request = useApiMutation<{ message: string; token?: string }, void>(
    () => api.post("/auth/request-email-verification"),
    {
      onSuccess: (result) => toast.push(result.token ? `Verification token issued: ${result.token}` : result.message),
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  return (
    <div className="cs-container py-12">
      <PageHeader eyebrow="Account" title="Verify your email" description="Verification requires a token issued by the server while you are signed in." />
      <AuthCard title="Email verification" description="Paste the token from your verification message.">
        <form className="mt-6 space-y-4" onSubmit={form.handleSubmit((values) => verify.mutate(values))}>
          <Field label="Verification token" error={form.formState.errors.token?.message}>
            <input className="cs-input" {...form.register("token")} />
          </Field>
          <button className="cs-btn-primary w-full" type="submit" disabled={verify.isPending}>Verify email</button>
        </form>
        <button className="cs-btn-secondary mt-4 w-full" type="button" onClick={() => setConfirm(true)}>Request a new token</button>
        <ConfirmDialog
          open={confirm}
          title="Request a verification token?"
          description="The server will issue a new verification token for your account."
          confirmLabel="Request token"
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false);
            request.mutate();
          }}
        />
      </AuthCard>
    </div>
  );
}
