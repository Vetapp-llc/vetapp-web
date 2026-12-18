import { PetPage } from "@/components/dashboard/pages/PetPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ owner?: string | string[]; alert?: string }>;
}) {
  const { id } = await params;
  const { owner, alert } = await searchParams;
  return <PetPage key={JSON.stringify([id, alert])} petId={decodeURIComponent(id)} ownerProof={typeof owner === "string" ? owner : undefined} />;
}
