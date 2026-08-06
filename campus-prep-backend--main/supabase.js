const { createClient } = require('@supabase/supabase-js');

const hasSupabaseConfig = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY;
const supabase = hasSupabaseConfig
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
  : new Proxy({}, {
      get() {
        throw new Error('Supabase is not configured');
      }
    });

module.exports = supabase;
