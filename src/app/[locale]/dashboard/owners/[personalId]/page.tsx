import { OwnerPage } from "@/components/dashboard/pages/OwnerPage";

export default async function Page({ params }: { params: Promise<{ personalId: string }> }) {
  const { personalId } = await params;
  return <OwnerPage personalId={decodeURIComponent(personalId)} />;
}
