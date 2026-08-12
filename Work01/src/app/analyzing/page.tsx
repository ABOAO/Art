import type { Metadata } from 'next';
import { AnalysisLoader } from '@/components/AnalysisLoader';
import { BackgroundArt } from '@/components/BackgroundArt';

export const metadata: Metadata = {
  title: '正在分析你的旅行人格',
  robots: { index: false, follow: false },
};

export default function AnalyzingPage() {
  return (
    <main className="relative min-h-dvh overflow-hidden">
      <BackgroundArt />
      <AnalysisLoader />
    </main>
  );
}
