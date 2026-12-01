require('dotenv').config();
const express = require('express');
const path = require('path');
const { settings } = require('./config/supabase');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '24kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/api/health', (req, res) => res.status(200).json({ status: 'ok', app: 'Laan' }));
app.get('/api/config', (req, res) => {
  try {
    const { url, key } = settings();
    res.status(200).json({ supabaseUrl: url, supabasePublishableKey: key });
  } catch (error) { res.status(503).json({ error: 'Supabase is not configured yet.' }); }
});
app.use('/api/currency', require('./routes/currency'));
app.use('/api', require('./routes/data'));
app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.type === 'entity.parse.failed' ? 'Invalid JSON.' : 'Unexpected server error.' });
});
const PORT = Number(process.env.PORT) || 3000;
if (require.main === module) app.listen(PORT, '0.0.0.0', () => console.log(`Laan running at http://localhost:${PORT}`));
module.exports = app;
