import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api, errorMessage } from "../lib/api";
import { useApiMutation } from "../lib/query";
import { useToast } from "../components/Toast";
import { Field, PageHeader } from "../components/ui";

const contactSchema = z.object({
  name: z.string().min(2, "Enter your name").max(160),
  email: z.string().email("Enter a valid email address"),
  subject: z.string().min(3, "Add a subject").max(200),
  message: z.string().min(5, "Add a short message").max(5000),
});
type ContactValues = z.infer<typeof contactSchema>;

export default function Contact() {
  const toast = useToast();
  const form = useForm<z.input<typeof contactSchema>, unknown, z.output<typeof contactSchema>>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", subject: "", message: "" },
  });
  const mutation = useApiMutation<{ id: number; message: string }, ContactValues>(
    (values) => api.post("/public/contact", values),
    {
      onSuccess: (result) => {
        toast.push(result.message || "Your message has been recorded.");
        form.reset();
      },
      onError: (error) => toast.push(errorMessage(error), "error"),
    },
  );

  return (
    <div className="cs-container py-14">
      <PageHeader eyebrow="Contact" title="Send a message" description="Your message is recorded by the platform and becomes visible to administrators." />
      <form className="cs-panel max-w-2xl space-y-5 p-5 sm:p-7" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={form.formState.errors.name?.message}>
            <input className="cs-input" {...form.register("name")} autoComplete="name" />
          </Field>
          <Field label="Email" error={form.formState.errors.email?.message}>
            <input className="cs-input" type="email" {...form.register("email")} autoComplete="email" />
          </Field>
        </div>
        <Field label="Subject" error={form.formState.errors.subject?.message}>
          <input className="cs-input" {...form.register("subject")} />
        </Field>
        <Field label="Message" error={form.formState.errors.message?.message}>
          <textarea className="cs-input min-h-36" {...form.register("message")} />
        </Field>
        <button className="cs-btn-primary" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Sending…" : "Send message"}
        </button>
      </form>
    </div>
  );
}