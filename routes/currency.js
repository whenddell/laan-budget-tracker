const express = require('express');
const router = express.Router();
const ratesCache = new Map();
const CURRENCIES = new Set(['PHP','USD','EUR','JPY','KRW','SGD','THB','MYR','IDR','AUD','GBP','CAD','CHF','NZD','CNY','HKD','INR']);

router.get('/', async (req, res) => {
  const from = String(req.query.from || 'PHP').toUpperCase();
  const to = String(req.query.to || 'JPY').toUpperCase();
  const amount = Number(req.query.amount || 1);
  if (!CURRENCIES.has(from) || !CURRENCIES.has(to) || !Number.isFinite(amount) || amount <= 0 || amount > 1000000000) {
    return res.status(400).json({ error: 'Enter supported currencies and a positive amount.' });
  }
  if (from === to) return res.status(200).json({ from, to, amount, rate: 1, converted: amount, date: new Date().toISOString().slice(0,10) });
  const key = `${from}-${to}`;
  try {
    let entry = ratesCache.get(key);
    if (!entry || entry.expires < Date.now()) {
      // Frankfurter provides reference rates (not a bank/card exchange quote).
      const endpoint = `https://api.frankfurter.dev/v1/latest?base=${from}&symbols=${to}`;
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(7500) });
      if (!response.ok) throw new Error(`Frankfurter HTTP ${response.status}`);
      const data = await response.json();
      const rate = Number(data.rates?.[to]);
      if (!Number.isFinite(rate) || rate <= 0) throw new Error('Exchange rate unavailable');
      entry = { rate, date: data.date, expires: Date.now() + 30 * 60 * 1000 };
      ratesCache.set(key, entry);
    }
    return res.status(200).json({ from, to, amount, rate: entry.rate, converted: Math.round(amount * entry.rate * 100) / 100, date: entry.date });
  } catch (error) {
    console.error('Currency fetch:', error.message);
    return res.status(502).json({ error: 'Exchange rates are temporarily unavailable. Try again later.' });
  }
});
module.exports = router;
