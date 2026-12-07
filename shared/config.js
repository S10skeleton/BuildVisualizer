// Public Supabase settings (the publishable key is safe to ship; security comes from row-level rules).
// Leave both empty to run the app in demo mode with browser storage.
const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}
export const SUPABASE_URL = env.VITE_SUPABASE_URL ?? 'https://mixgssfuctcqmufmdqrr.supabase.co'
export const SUPABASE_KEY = env.VITE_SUPABASE_KEY ?? 'sb_publishable_7QJXUHh-8qThGJBQvHyj0Q_GLif6-j_'
