import type { Metadata } from "next"
import { AppShell } from "@/components/app-shell"
import { NicheLanding } from "@/components/growth/niche-landing"

export const metadata: Metadata = {
  title: "AI for Electricians | HEGEVA AI",
  description: "A HEGEVA workspace for electricians to organise customers, quotes, invoices and follow-ups, with owner-approved next actions.",
  alternates: { canonical: "/for-electricians" },
  openGraph: {
    title: "AI for Electricians | HEGEVA AI",
    description: "A HEGEVA workspace for electricians to organise customers, quotes, invoices and follow-ups, with owner-approved next actions.",
    url: "/for-electricians",
    type: "website",
  },
}

export default function NichePage() {
  return (
    <AppShell>
      <NicheLanding slug="for-electricians" labels={{"en":"electricians","hu":"villanyszerelőknek","de":"Elektriker","fr":"électriciens","es":"electricistas"}} />
      <section id="sample-quote" className="mx-auto my-12 max-w-3xl px-6" lang="en">
        <h2 className="text-2xl font-semibold">Outdoor lighting quote example</h2>
        <p className="mt-3">
          See how to list fittings, materials and labour for a two-light installation.
        </p>
        <div className="mt-5 flex flex-wrap gap-4">
          <a href="/hegeva-outdoor-lighting-sample-quote.pdf" download className="underline">
            Download the sample quote (PDF)
          </a>
          <a href="/challenge" className="underline">
            Build your own quote
          </a>
        </div>
      </section>
    </AppShell>
  )
}
