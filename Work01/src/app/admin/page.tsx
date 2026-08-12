import type { Metadata } from 'next';
import { AdminConsole } from '@/components/admin/AdminConsole';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: '活動後台',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <main className="min-h-dvh py-10">
      <div className="shell shell-wide">
        <AdminConsole />
      </div>
    </main>
  );
}
