import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BookOpen, MailCheck, MessageSquare, Send } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import GradientButton from "../components/kokonutui/gradient-button";
import { Field, PageHeader, SectionCard } from "../components/ui";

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
  const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: user?.name || "", email: user?.email || "", subject: "", message: "" },
  });
  const mutation = useApiMutation<{ id: number; message: string }, Values>(
    (values) => api.post("/public/contact", values),
    {
      onSuccess: (result) => {
        toast.push(result.message || "Support message recorded.");
        form.reset({ ...form.getValues(), subject: "", message: "" });
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <>
      <PageHeader
        eyebrow="Client portal"
        title="Support"
        description="Ask a question or use project messages for work-specific discussions."
      />
      <div className="grid gap-5 lg:grid-cols-[1.5fr_0.9fr]">
        <SectionCard title="Send a support message" description="We reply to the email address below">
          <form className="space-y-5" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" error={form.formState.errors.name?.message}>
                <input className="cs-input" autoComplete="name" {...form.register("name")} />
              </Field>
              <Field label="Email" error={form.formState.errors.email?.message}>
                <input className="cs-input" type="email" autoComplete="email" {...form.register("email")} />
              </Field>
            </div>
            <Field label="Subject" error={form.formState.errors.subject?.message}>
              <input className="cs-input" placeholder="What is this about?" {...form.register("subject")} />
            </Field>
            <Field label="Message" error={form.formState.errors.message?.message} hint="Include request references if your question is about a specific project.">
              <textarea className="cs-input min-h-36" placeholder="Describe your question…" {...form.register("message")} />
            </Field>
            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <GradientButton className="h-10 rounded-xl px-4 text-sm" type="submit" disabled={mutation.isPending} icon={<Send size={15} />}>
                {mutation.isPending ? "Sending…" : "Send message"}
              </GradientButton>
              <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                <MailCheck size={14} />
                Replies go to your account email.
              </p>
            </div>
          </form>
        </SectionCard>

        <div className="grid h-fit gap-5">
          <SectionCard title="Project-specific questions" description="Faster for work in progress">
            <p className="text-sm leading-relaxed text-muted">
              Use project messages to talk about a particular request. The conversation stays attached to the
              project, so the team sees the full history. Internal team notes are never shown in client views.
            </p>
            <Link to="/client/messages" className="cs-btn-secondary mt-4">
              <MessageSquare size={15} />
              Open messages
            </Link>
          </SectionCard>

          <SectionCard title="Before you write" description="A quick checklist">
            <ul className="grid gap-2 text-sm text-muted">
              <li className="flex gap-2">
                <BookOpen size={15} className="mt-0.5 shrink-0 text-brand-600" />
                Check the project timeline for recent status updates.
              </li>
              <li className="flex gap-2">
                <BookOpen size={15} className="mt-0.5 shrink-0 text-brand-600" />
                Include the request reference (for example #12) when relevant.
              </li>
              <li className="flex gap-2">
                <BookOpen size={15} className="mt-0.5 shrink-0 text-brand-600" />
                For billing questions, mention the invoice number.
              </li>
            </ul>
          </SectionCard>
        </div>
      </div>
    </>
  );
}