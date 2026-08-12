'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { QuizCard } from '@/components/QuizCard';
import { QuizProgress } from '@/components/QuizProgress';
import { Button } from '@/components/ui/Button';
import { trackEvent } from '@/lib/client/analytics';
import { clearProgress, loadProgress, saveProgress } from '@/lib/client/quizStorage';
import { QUIZ_QUESTIONS, TOTAL_QUESTIONS } from '@/lib/quiz/questions';
import type { QuizAnswers } from '@/lib/quiz/scoring';
import { cn } from '@/lib/utils/cn';

const TRANSITION_MS = 320;
const SWIPE_THRESHOLD = 56;

export function QuizFlow() {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');
  const [locked, setLocked] = useState(false);
  const [resumeCandidate, setResumeCandidate] = useState<{ answers: QuizAnswers; lastQuestionId: number } | null>(
    null,
  );
  const startTracked = useRef(false);
  const touchStartX = useRef<number | null>(null);
  const timers = useRef<number[]>([]);

  const question = QUIZ_QUESTIONS[index];
  const selected = answers[question.id];

  // 重新整理後詢問是否恢復進度
  useEffect(() => {
    const stored = loadProgress();
    if (stored && Object.keys(stored.answers).length > 0) {
      setResumeCandidate({ answers: stored.answers, lastQuestionId: stored.lastQuestionId });
    }
  }, []);

  useEffect(() => {
    if (startTracked.current) return;
    startTracked.current = true;
    trackEvent('quiz_start', { payload: { from: 'quiz_page' } });
  }, []);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  const goTo = useCallback((nextIndex: number, nextDirection: 'forward' | 'backward') => {
    setDirection(nextDirection);
    setIndex(nextIndex);
  }, []);

  const handleSelect = useCallback(
    (optionId: string) => {
      if (locked || resumeCandidate) return;
      setLocked(true);

      const nextAnswers: QuizAnswers = { ...answers, [question.id]: optionId };
      setAnswers(nextAnswers);
      saveProgress(nextAnswers, question.id);

      trackEvent('quiz_answer', {
        payload: { questionId: question.id, optionId, answered: Object.keys(nextAnswers).length },
      });

      const timer = window.setTimeout(() => {
        if (index + 1 >= TOTAL_QUESTIONS) {
          router.push('/analyzing');
          return;
        }
        goTo(index + 1, 'forward');
        setLocked(false);
      }, TRANSITION_MS);

      timers.current.push(timer);
    },
    [answers, goTo, index, locked, question.id, resumeCandidate, router],
  );

  const handleBack = useCallback(() => {
    if (index === 0 || locked) return;
    goTo(index - 1, 'backward');
  }, [goTo, index, locked]);

  const handleForward = useCallback(() => {
    // 只有已作答的題目才允許往前滑
    if (locked || !answers[question.id] || index + 1 >= TOTAL_QUESTIONS) return;
    goTo(index + 1, 'forward');
  }, [answers, goTo, index, locked, question.id]);

  const resume = useCallback(() => {
    if (!resumeCandidate) return;
    const answeredIds = QUIZ_QUESTIONS.filter((q) => resumeCandidate.answers[q.id]).map((q) => q.id);
    const lastAnswered = answeredIds.length > 0 ? Math.max(...answeredIds) : 0;
    const nextIndex = Math.min(lastAnswered, TOTAL_QUESTIONS - 1);

    setAnswers(resumeCandidate.answers);
    setIndex(nextIndex);
    setResumeCandidate(null);
  }, [resumeCandidate]);

  const restart = useCallback(() => {
    clearProgress();
    setAnswers({});
    setIndex(0);
    setResumeCandidate(null);
  }, []);

  return (
    <div className="relative min-h-dvh pb-16">
      <QuizProgress
        current={index + 1}
        total={TOTAL_QUESTIONS}
        onBack={handleBack}
        canGoBack={index > 0 && !locked}
      />

      {resumeCandidate && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/35 px-5 pb-8 backdrop-blur-[2px] md:items-center md:pb-0">
          <div className="card anim-fade-up w-full max-w-[380px] p-6">
            <h2 className="text-[18px] font-bold tracking-tight">要接續上次的進度嗎？</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
              你上次已經回答了 {Object.keys(resumeCandidate.answers).length} 題。
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Button onClick={resume} fullWidth size="lg">
                接續作答
              </Button>
              <Button onClick={restart} variant="ghost" fullWidth>
                重新開始
              </Button>
            </div>
          </div>
        </div>
      )}

      <div
        className="shell pt-6"
        onTouchStart={(event) => {
          touchStartX.current = event.touches[0].clientX;
        }}
        onTouchEnd={(event) => {
          if (touchStartX.current === null) return;
          const delta = event.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (delta > SWIPE_THRESHOLD) handleBack();
          else if (delta < -SWIPE_THRESHOLD) handleForward();
        }}
      >
        <div key={question.id} className={direction === 'forward' ? 'anim-in-right' : 'anim-in-left'}>
          <p className="text-[12px] font-bold tracking-[0.16em] text-muted">
            QUESTION {String(question.id).padStart(2, '0')}
          </p>

          <h1 className="mt-3 text-[clamp(21px,5.8vw,26px)] font-bold leading-[1.4] tracking-[-0.01em] text-balance">
            {question.title}
          </h1>

          <div className="mt-7 space-y-2.5" data-stagger>
            {question.options.map((option, optionIndex) => (
              <QuizCard
                key={option.id}
                option={option}
                index={optionIndex}
                selected={selected === option.id}
                dimmed={Boolean(selected) && selected !== option.id}
                disabled={locked || Boolean(resumeCandidate)}
                onSelect={() => handleSelect(option.id)}
              />
            ))}
          </div>
        </div>

        <p className={cn('mt-8 text-center text-[12.5px] text-muted', index === 0 ? 'opacity-100' : 'opacity-70')}>
          沒有對錯，選最接近你第一反應的那個
        </p>
      </div>
    </div>
  );
}
