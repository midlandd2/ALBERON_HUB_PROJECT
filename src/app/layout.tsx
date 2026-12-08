import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Alberon Hub',
  description: 'Atlas vivo, enciclopédia canônica e sincronização do mundo de Alberon',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-stone-950 text-stone-100 antialiased">
        {children}
      </body>
    </html>
  );
}
