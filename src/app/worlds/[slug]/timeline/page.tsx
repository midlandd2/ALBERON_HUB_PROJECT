import { TimelineView } from '@/components/timeline/TimelineView';

export default async function WorldTimelinePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <TimelineView worldSlug={slug} />;
}
