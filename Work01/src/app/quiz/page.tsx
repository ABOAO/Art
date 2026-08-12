import type { Metadata } from 'next';
import { QuizFlow } from '@/components/QuizFlow';

export const metadata: Metadata = {
  title: '旅行人格測驗',
  description: '10 個問題，測出你的旅行人格與命定旅行目的地。',
  robots: { index: false, follow: true },
};

export default function QuizPage() {
  return (
    <main className="relative min-h-dvh">
      <QuizFlow />
    </main>
  );
}
