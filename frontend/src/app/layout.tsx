import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { GlobalStatusBar } from '@/components/layout/GlobalStatusBar';
import { LanguageProvider } from '@/context/LanguageContext';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const viewport: Viewport = {
  themeColor: '#B91C1C',
};

export const metadata: Metadata = {
  title: 'UKIS 2026 (P-011) | AI Mountain Disaster Early-Warning Intelligence — USDMA Devbhoomi',
  description:
    'Uttarakhand State Disaster Management Authority & ITDA Uttarakhand Early-Warning Platform for Mountain Hazards (GLOF, Landslides, Slopes, Cloudbursts, Seismicity).',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'UKIS Alert',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function(err) {
                    console.warn('[UKIS] Service Worker registration failed:', err);
                  });
                });
              }
            `,
          }}
        />
      </head>
      <body className="bg-slate-50 text-slate-900 min-h-screen flex flex-col antialiased selection:bg-blue-900 selection:text-white font-sans">
        <LanguageProvider>
          <div id="main-content" className="flex-1 flex flex-col min-w-0">
            {children}
          </div>
          <GlobalStatusBar />
        </LanguageProvider>
      </body>
    </html>
  );
}
