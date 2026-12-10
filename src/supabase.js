import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const missingEnv = !url || !key

// The anon key is safe in the browser. Row Level Security on the flip_ tables
// makes sure only users listed in admin_users can read or change anything.
export const supabase = createClient(url || 'http://localhost', key || 'missing-key')
