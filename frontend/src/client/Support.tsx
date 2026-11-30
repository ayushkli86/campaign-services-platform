import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import { Field, PageHeader } from "../components/ui";

const schema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  email: z.string().email("Enter a valid email"),
  subject: z.string().min(3, "Add a subject").max(200),
  message: z.string().min(5, "Describe your question").max(5000),
});
type Values = z.infer<typeof schema>;

export default function ClientSupport() {
  const toast = useToast();
  const { user } = useAuth();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: user?.name || "", email: user?.email || "", subject: "", message: "" },
  });
  const mutation = useApiMutation<{ id: number; message: string }, Values>(
    (values) => api.post("/public/contact", values),
    {
      onSuccess: (result) => { toast.push(result.message || "Support message recorded."); form.reset({ ...form.getValues(), subject: "", message: "" }); },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );
  return (
    <>
      <PageHeader eyebrow="Client portal" title="Support" description="Ask a question or use project messages for work-specific discussions." />
      <div className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
        <form className="cs-panel space-y-4 p-6" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" error={form.formState.errors.name?.message}><input className="cs-input" {...form.register("name")} /></Field>
            <Field label="Email" error={form.formState.errors.email?.message}><input className="cs-input" type="email" {...form.register("email")} /></Field>
          </div>
          <Field label="Subject" error={form.formState.errors.subject?.message}><input className="cs-input" {...form.register("subject")} /></Field>
          <Field label="Message" error={form.formState.errors.message?.message}><textarea className="cs-input min-h-36" {...form.register("message")} /></Field>
          <button className="cs-btn-primary" type="submit" disabled={mutation.isPending}>Send support message</button>
        </form>
        <aside className="cs-panel h-fit p-6">
          <h2 className="font-display font-bold">Project-specific questions</h2>
          <p className="mt-2 text-sm text-muted">Use the messages page to talk about a particular request. Internal team notes are never shown in client views.</p>
          <Link to="/client/messages" className="cs-btn-secondary mt-4">Open messages</Link>
        </aside>
      </div>
    </>
  );
}
