import { OpenQuestionsPanel } from '@/components/questions/OpenQuestionsPanel';

export default async function WorldQuestionsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <OpenQuestionsPanel worldSlug={slug} />;
}
