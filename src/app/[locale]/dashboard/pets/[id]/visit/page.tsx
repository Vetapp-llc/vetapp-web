import { VisitPage } from "@/components/dashboard/pages/VisitPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ owner?: string | string[] }>;
}) {
  const { id } = await params;
  const { owner } = await searchParams;
  return <VisitPage petId={decodeURIComponent(id)} ownerProof={typeof owner === "string" ? owner : undefined} />;
}
