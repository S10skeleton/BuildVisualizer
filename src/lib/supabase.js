import { createClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from '../../shared/config'

export const cloud = Boolean(SUPABASE_URL && SUPABASE_KEY)
export const supabase = cloud ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } }) : null
