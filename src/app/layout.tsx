import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Alberon Hub',
    template: '%s | Alberon Hub',
  },
  description:
    'Atlas vivo híbrido, enciclopédia canônica, linha do tempo Gariana e sincronização bidirecional com Google Docs.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-stone-950 font-sans text-stone-100 antialiased selection:bg-amber-500/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
