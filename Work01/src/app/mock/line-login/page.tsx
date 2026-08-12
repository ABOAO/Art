import { Suspense } from 'react';
import type { Metadata } from 'next';
import { MockLineLogin } from '@/components/MockLineLogin';
import { LoadingBlock } from '@/components/ui/States';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '模擬 LINE 登入',
  robots: { index: false, follow: false },
};

export default function MockLineLoginPage() {
  return (
    <main className="min-h-dvh">
      <Suspense fallback={<LoadingBlock />}>
        <MockLineLogin />
      </Suspense>
    </main>
  );
}
