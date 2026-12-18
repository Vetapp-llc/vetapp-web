import { VisitPage } from "@/components/dashboard/pages/VisitPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tp?: string; owner?: string | string[] }>;
}) {
  const { id } = await params;
  const { owner, tp } = await searchParams;
  return <VisitPage initialType={tp === "115" ? 115 : undefined} petId={decodeURIComponent(id)} ownerProof={typeof owner === "string" ? owner : undefined} />;
}
