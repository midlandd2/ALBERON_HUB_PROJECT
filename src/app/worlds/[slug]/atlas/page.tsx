import { Suspense } from 'react';
import { AtlasClient } from '@/components/atlas/AtlasClient';

export default async function WorldAtlasPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1600px] p-4 sm:p-6">
          <div className="flex min-h-[480px] items-center justify-center rounded-xl border border-stone-800 bg-stone-900/70 text-sm text-stone-300">
            Carregando Atlas vivo de {slug}...
          </div>
        </div>
      }
    >
      <AtlasClient worldSlug={slug} />
    </Suspense>
  );
}
