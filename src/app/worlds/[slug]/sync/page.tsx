import { SyncCenterView } from '@/components/sync/SyncCenterView';

export default async function WorldSyncPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <SyncCenterView worldSlug={slug} />;
}
