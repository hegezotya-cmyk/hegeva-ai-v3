import type { Metadata } from "next"
import Link from "next/link"
import { AppShell } from "@/components/app-shell"

const route = "/quote-follow-up-email-templates"
const description = "Three follow-up email templates for tradespeople and contractors after sending a quote or estimate."

export const metadata: Metadata = {
  title: "Quote & Estimate Follow-Up Email Templates",
  description,
  alternates: { canonical: route },
  openGraph: { title: "Quote & Estimate Follow-Up Email Templates", description, url: route, type: "website" },
}

const templates = [
  {
    title: "Check that the estimate arrived",
    subject: "Quick check on your [job] estimate",
    body: "Hi [First name],\n\nJust checking that you received the estimate for [job]. If anything about the work or timing is unclear, reply here and I’ll be happy to go through it.\n\nThanks,\n[Your name]",
  },
  {
    title: "Offer a clear next step",
    subject: "Next steps for [job]",
    body: "Hi [First name],\n\nAre you still looking to go ahead with [job]? If so, let me know which dates work for you and I’ll confirm what I have available. If the scope has changed, I can update the estimate.\n\nThanks,\n[Your name]",
  },
  {
    title: "Close the loop politely",
    subject: "Checking in one last time about [job]",
    body: "Hi [First name],\n\nI’m checking in once more about the estimate for [job]. If you’ve put the project on hold, that’s absolutely fine. You’re welcome to get back in touch when you’re ready.\n\nThanks,\n[Your name]",
  },
]

export default function QuoteFollowUpTemplatesPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-8 px-6 py-12" lang="en">
        <header className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Quote and estimate follow-up emails</h1>
          <p className="text-lg text-muted-foreground">
            Sent a price for a job and haven’t heard back? Copy a message below and replace the details in brackets.
          </p>
        </header>
        {templates.map(({ title, subject, body }) => (
          <section key={title} className="space-y-4 rounded-xl border bg-card p-6">
            <h2 className="text-xl font-semibold">{title}</h2>
            <p><strong>Subject</strong> {subject}</p>
            <p className="whitespace-pre-wrap leading-relaxed">{body}</p>
          </section>
        ))}
        <section className="space-y-4 rounded-xl border bg-card p-6">
          <h2 className="text-xl font-semibold">Try a follow-up in HEGEVA AI</h2>
          <p className="text-muted-foreground">See how HEGEVA identifies an estimate that needs attention in a sample business.</p>
          <Link href="/challenge" className="inline-flex rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground">
            Try the 60-second demo
          </Link>
        </section>
      </div>
    </AppShell>
  )
}
