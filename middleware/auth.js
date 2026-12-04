const client = require('../config/supabase');
const secure = process.env.NODE_ENV === 'production';
const options = { httpOnly: true, sameSite: 'lax', secure, path: '/' };
function cookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || '')
      .split(';')
      .filter((x) => x.includes('='))
      .map((x) => {
        const i = x.indexOf('=');
        return [x.slice(0, i).trim(), x.slice(i + 1).trim()];
      })
  );
}
function setSession(res, session) {
  res.cookie('laan_access', session.access_token, { ...options, maxAge: 7 * 86400000 });
  res.cookie('laan_refresh', session.refresh_token, { ...options, maxAge: 7 * 86400000 });
}
function clearSession(res) {
  res.clearCookie('laan_access', options);
  res.clearCookie('laan_refresh', options);
}
async function requireAuth(req, res, next) {
  const jar = cookies(req);
  const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || '');
  let token = bearer ? bearer[1] : jar.laan_access;
  let result = token ? await client().auth.getUser(token) : null;
  if ((!result || result.error || !result.data.user) && !bearer && jar.laan_refresh) {
    const refreshed = await client().auth.refreshSession({ refresh_token: jar.laan_refresh });
    if (!refreshed.error && refreshed.data.session) {
      setSession(res, refreshed.data.session);
      token = refreshed.data.session.access_token;
      result = await client().auth.getUser(token);
    }
  }
  if (!result || result.error || !result.data.user)
    return res.status(401).json({ message: 'Please sign in.' });
  req.user = result.data.user;
  req.db = client(token);
  req.token = token;
  next();
}
module.exports = { requireAuth, setSession, clearSession, cookies };
