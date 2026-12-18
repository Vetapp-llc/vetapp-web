import { PetPage } from "@/components/dashboard/pages/PetPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ owner?: string | string[] }>;
}) {
  const { id } = await params;
  const { owner } = await searchParams;
  return <PetPage petId={decodeURIComponent(id)} ownerProof={typeof owner === "string" ? owner : undefined} />;
}
