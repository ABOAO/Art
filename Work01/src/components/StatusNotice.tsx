'use client';

import { useEffect, useRef } from 'react';
import { useToast } from '@/components/ui/Toast';

const MESSAGES: Record<string, { text: string; tone: 'success' | 'error' | 'default' }> = {
  joined: { text: '已取得抽獎資格 🎟', tone: 'success' },
  need_friend: { text: '再加入官方帳號就完成了', tone: 'default' },
  cancelled: { text: '已取消 LINE 登入', tone: 'default' },
  state_mismatch: { text: '登入連結已失效，請重新嘗試。', tone: 'error' },
  error: { text: '登入過程發生問題，請稍後再試。', tone: 'error' },
};

/** 把 redirect 帶回來的 ?status= 轉成 Toast。 */
export function StatusNotice({ status }: { status?: string }) {
  const { toast } = useToast();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current || !status) return;
    shown.current = true;
    const message = MESSAGES[status];
    if (message) toast(message.text, message.tone);
  }, [status, toast]);

  return null;
}
