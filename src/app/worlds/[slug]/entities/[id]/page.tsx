import { EntityDetailView } from '@/components/encyclopedia/EntityDetailView';

export default async function WorldEntityDetailPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  return <EntityDetailView worldSlug={slug} entityId={id} />;
}
