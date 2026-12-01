import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cfg = window.CONFIG.supabase || {};
export const isSupabaseConfigured = Boolean(cfg.url && cfg.anonKey);
export const supabase = isSupabaseConfigured
  ? createClient(cfg.url, cfg.anonKey)
  : null;
