'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/States';
import { postJson } from '@/lib/client/api';
import { trackEvent } from '@/lib/client/analytics';
import { cacheResult, clearProgress, loadProgress } from '@/lib/client/quizStorage';
import { isComplete } from '@/lib/quiz/scoring';
import type { ResultView } from '@/lib/services/resultService';

const CHECKS = ['旅行節奏', '探索慾', '社交偏好', '環境偏好', '計畫程度', '冒險程度'];
const CHECK_INTERVAL = 340;
const MIN_DURATION = CHECKS.length * CHECK_INTERVAL + 620;

type Phase = 'analyzing' | 'ready' | 'error';

/**
 * 完成第 10 題之後的分析動畫。
 * 動畫進行的同時把答案送到 Server 計分，兩者都完成才顯示「查看我的結果」。
 */
export function AnalysisLoader() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('analyzing');
  const [checked, setChecked] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const submission = useRef<Promise<{ result: ResultView }> | null>(null);

  useEffect(() => {
    const progress = loadProgress();
    if (!progress || !isComplete(progress.answers)) {
      router.replace('/quiz');
      return;
    }

    let active = true;
    const startedAt = Date.now();
    const timers: number[] = [];

    CHECKS.forEach((_, index) => {
      timers.push(
        window.setTimeout(() => setChecked(index + 1), CHECK_INTERVAL * (index + 1)),
      );
    });

    void (async () => {
      try {
        submission.current ??= postJson<{ result: ResultView }>('/api/quiz/complete', {
          answers: progress.answers,
        });
        const { result } = await submission.current;
        if (!active) return;
        cacheResult(result);
        clearProgress();
        trackEvent('quiz_complete', {
          countryResult: result.country.code,
          payload: { matchPercentage: result.matchPercentage },
        });

        const elapsed = Date.now() - startedAt;
        timers.push(
          window.setTimeout(() => {
            setChecked(CHECKS.length);
            setPhase('ready');
          }, Math.max(0, MIN_DURATION - elapsed)),
        );
      } catch (error) {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : '分析失敗，請重新作答。');
        setPhase('error');
      }
    })();

    return () => {
      active = false;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [router]);

  if (phase === 'error') {
    return (
      <div className="shell pt-24">
        <ErrorState
          title="分析沒有完成"
          description={errorMessage}
          actionLabel="重新作答"
          actionHref="/quiz"
        />
      </div>
    );
  }

  return (
    <div className="shell flex min-h-dvh flex-col justify-center py-16">
      <div className="anim-fade-up">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="anim-spin size-[18px] rounded-full border-[2.5px] border-ink/12 border-t-[var(--accent)]"
            style={{ opacity: phase === 'ready' ? 0 : 1 }}
          />
          <h1 className="text-[19px] font-bold tracking-tight">
            {phase === 'ready' ? '找到與你最匹配的旅行目的地' : '正在分析你的旅行人格'}
          </h1>
        </div>

        <ul className="mt-8 space-y-3.5">
          {CHECKS.map((label, index) => {
            const done = index < checked;
            return (
              <li
                key={label}
                className="flex items-center gap-3 transition-all duration-300 ease-[var(--ease-smooth)]"
                style={{ opacity: done ? 1 : 0.3, transform: done ? 'none' : 'translateY(4px)' }}
              >
                <span
                  className={`flex size-6 items-center justify-center rounded-full transition-colors duration-300 ${
                    done ? 'bg-[var(--accent)] text-white' : 'bg-cream-deep text-transparent'
                  }`}
                >
                  <svg viewBox="0 0 24 24" className="size-[13px]" fill="none" aria-hidden>
                    <path
                      d="M5 13l4 4L19 7"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className={`text-[15px] ${done ? 'font-bold text-ink' : 'text-muted'}`}>{label}</span>
              </li>
            );
          })}
        </ul>

        <div className="mt-12 min-h-[56px]">
          {phase === 'ready' && (
            <div className="anim-fade-up">
              <Button size="lg" fullWidth onClick={() => router.push('/result')}>
                查看我的結果
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
