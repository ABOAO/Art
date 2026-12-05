import type { Metadata, Viewport } from 'next';
import { AnalyticsScripts } from '@/components/AnalyticsScripts';
import { ToastProvider } from '@/components/ui/Toast';
import { publicEnv } from '@/lib/config/env';
import './globals.css';

const TITLE = '如果明天可以消失 7 天，你的個性最適合去哪個國家？';
const DESCRIPTION = '10 個問題，測出你的旅行人格與命定旅行目的地。約 60 秒完成，不需要登入。';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: {
    default: TITLE,
    template: `%s｜${publicEnv.campaignName}`,
  },
  description: DESCRIPTION,
  applicationName: publicEnv.campaignName,
  icons: { icon: '/art/travel-mark.svg' },
  keywords: ['旅行心理測驗', '旅行人格', '旅遊測驗', '命定旅行國家', '心理測驗'],
  openGraph: {
    type: 'website',
    locale: 'zh_TW',
    siteName: publicEnv.campaignName,
    title: TITLE,
    description: DESCRIPTION,
    url: publicEnv.siteUrl,
    images: [{ url: '/api/og', width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/api/og'],
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#F7F5F0',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW">
      <body className="min-h-dvh antialiased">
        <ToastProvider>{children}</ToastProvider>
        <AnalyticsScripts />
      </body>
    </html>
  );
}
