import { AtlasClient } from '@/components/atlas/AtlasClient';

export default async function WorldAtlasPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AtlasClient worldSlug={slug} />;
}
