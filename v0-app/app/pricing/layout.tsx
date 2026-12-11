import type { Metadata } from "next"

export const metadata: Metadata = { alternates: { canonical: "/pricing" } }

export default function PricingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
