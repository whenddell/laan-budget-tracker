require('dotenv').config();
const express = require('express');
const path = require('path');
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Browser mutations must originate from this application, not another website.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.get('origin');
    const allowed =
      (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL)?.replace(/\/$/, '') ||
      `http://localhost:${process.env.PORT || 3000}`;
    if (
      origin &&
      origin !== allowed &&
      !(
        process.env.NODE_ENV !== 'production' &&
        origin === `http://127.0.0.1:${process.env.PORT || 3000}`
      )
    )
      return res.status(403).json({ message: 'Origin not allowed.' });
    if (req.get('sec-fetch-site') === 'cross-site')
      return res.status(403).json({ message: 'Cross-site request denied.' });
  }
  next();
});
app.get('/api/health', (req, res) => res.json({ message: 'Laan server is running!' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/currency', require('./routes/currency'));
app.use('/api', require('./routes/data'));
app.use('/api', (req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use((err, req, res, next) => {
  console.error(err.message);
  res
    .status(err.type === 'entity.parse.failed' ? 400 : 500)
    .json({
      message: err.type === 'entity.parse.failed' ? 'Invalid JSON.' : 'Unexpected server error.',
    });
});
const PORT = process.env.PORT || 3000;
if (require.main === module)
  app.listen(PORT, '0.0.0.0', () => console.log(`Laan is running at http://localhost:${PORT}`));
module.exports = app;
