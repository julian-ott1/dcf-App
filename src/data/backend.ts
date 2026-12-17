import type { Backend } from '../types';
import { demoBackend } from './demo';

export const isLive = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

export async function getBackend(): Promise<Backend> {
  if (!isLive) return demoBackend;
  return (await import('./supabase')).supabaseBackend;
}
