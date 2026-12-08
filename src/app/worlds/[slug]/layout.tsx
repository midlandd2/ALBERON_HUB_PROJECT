import { HubShell } from '@/components/layout/HubShell';

export default async function WorldLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <HubShell worldSlug={slug}>{children}</HubShell>;
}
