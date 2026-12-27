import { redirect } from "next/navigation";

export default async function BusinessAssistantRedirect({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  redirect(`/assistant?businessId=${encodeURIComponent(businessId)}`);
}
