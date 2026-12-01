const { createClient } = require('@supabase/supabase-js');

function settings() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    const error = new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in your .env file or Render environment.');
    error.code = 'CONFIG_MISSING';
    throw error;
  }
  return { url, key };
}

function createPublicClient() {
  const { url, key } = settings();
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

// Requests use the signed-in user's access token. Supabase RLS enforces ownership.
function createUserClient(accessToken) {
  const { url, key } = settings();
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

async function requireUser(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ error: 'Please sign in.' });
  try {
    const accessToken = match[1];
    const verifier = createPublicClient();
    const { data, error } = await verifier.auth.getUser(accessToken);
    if (error || !data?.user) return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    req.user = data.user;
    req.db = createUserClient(accessToken);
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { settings, requireUser, createPublicClient, createUserClient };
