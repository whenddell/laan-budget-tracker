const router = require('express').Router();
const client = require('../config/supabase');
const { requireAuth, setSession, clearSession, cookies } = require('../middleware/auth');
function valid(email, password) {
  return (
    typeof email === 'string' &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    typeof password === 'string' &&
    password.length >= 8 &&
    password.length <= 128
  );
}
router.post('/signup', async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!valid(email, password) || typeof name !== 'string' || !name.trim() || name.length > 100)
    return res
      .status(400)
      .json({ message: 'Enter a name, valid email and password of at least 8 characters.' });
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { display_name: name.trim() },
      ...(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL
        ? {
            emailRedirectTo:
              (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL).replace(/\/$/, '') +
              '/login.html',
          }
        : {}),
    },
  });
  if (error) return res.status(error.status === 429 ? 429 : 400).json({ message: error.message });
  if (data.session) setSession(res, data.session);
  res
    .status(201)
    .json({
      signedIn: !!data.session,
      message: data.session
        ? 'Account created.'
        : 'Check your email to confirm your account, then sign in.',
    });
});
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password)
    return res.status(400).json({ message: 'Email and password are required.' });
  const { data, error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) return res.status(error.status === 429 ? 429 : 401).json({ message: error.message });
  setSession(res, data.session);
  res.json({ message: 'Signed in.' });
});
router.get('/me', requireAuth, (req, res) =>
  res.json({
    id: req.user.id,
    email: req.user.email,
    name: req.user.user_metadata?.display_name || req.user.email,
  })
);
router.post('/logout', async (req, res) => {
  const jar = cookies(req);
  if (jar.laan_access) {
    try {
      await client(jar.laan_access).auth.admin.signOut(jar.laan_access, 'local');
    } catch {}
  }
  clearSession(res);
  res.json({ message: 'Signed out.' });
});
module.exports = router;
