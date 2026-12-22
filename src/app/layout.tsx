import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource-variable/inter';
import '@/styles/globals.css';
import { IS_DEMO } from '@/config/app';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: IS_DEMO
    ? { default: 'Stride Admin (demo)', template: '%s · Stride Admin (demo)' }
    : { default: 'Stride Admin', template: '%s · Stride Admin' },
  description: IS_DEMO ? 'Stride Physical Therapy content admin — Phase 1 UI demonstration.' : 'Stride Physical Therapy content admin.',
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: '/favicon.png', type: 'image/png' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#113b40',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en-US">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
