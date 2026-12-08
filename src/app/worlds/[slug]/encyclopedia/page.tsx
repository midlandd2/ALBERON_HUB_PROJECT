import { EncyclopediaDirectory } from '@/components/encyclopedia/EncyclopediaDirectory';

export default async function WorldEncyclopediaPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <EncyclopediaDirectory worldSlug={slug} />;
}
