import { isSupabaseConfigured, serverEnv } from '../config/env';
import { memoryRepository } from './memory';
import { supabaseRepository } from './supabase';
import type { Repository } from './types';

let cached: Repository | null = null;
let warned = false;

/**
 * 取得目前使用的 Repository。
 * DB_DRIVER=supabase 且環境變數齊備 → Supabase；否則退回記憶體版本（開發 / Demo）。
 *
 * supabase.ts 本身只以動態 import 取得 client，
 * 因此在 memory 模式下不會實際建立任何 Supabase 連線。
 */
export function repo(): Repository {
  if (cached) return cached;

  if (serverEnv.dbDriver === 'supabase') {
    if (isSupabaseConfigured()) {
      cached = supabaseRepository;
      return cached;
    }
    if (!warned) {
      warned = true;
      console.warn(
        '[db] DB_DRIVER=supabase 但缺少 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY，已退回記憶體資料庫。',
      );
    }
  }

  cached = memoryRepository;
  return cached;
}

export type { Repository } from './types';
