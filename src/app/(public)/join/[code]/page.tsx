import { redirect } from "next/navigation";

/** Referral link: /join/MA0000123?team=A */
export default async function JoinPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ team?: string }> }) {
  const code = (await params).code.toUpperCase();
  const team = (await searchParams).team?.toUpperCase();
  redirect(`/register?sponsor=${encodeURIComponent(code)}${team === "A" || team === "B" ? `&team=${team}` : ""}`);
}
