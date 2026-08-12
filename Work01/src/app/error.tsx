'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/States';

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error('[app] unhandled error', error);
  }, [error]);

  return (
    <main className="min-h-dvh">
      <div className="shell pt-24">
        <ErrorState
          title="頁面出了一點狀況"
          description="請再試一次，或回到首頁重新開始測驗。"
          actionLabel="重新載入"
          onAction={reset}
        />
      </div>
    </main>
  );
}
