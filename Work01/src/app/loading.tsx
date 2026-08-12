import { LoadingBlock } from '@/components/ui/States';

export default function Loading() {
  return (
    <main className="min-h-dvh">
      <div className="shell pt-24">
        <LoadingBlock />
      </div>
    </main>
  );
}
