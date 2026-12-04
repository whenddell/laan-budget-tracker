const router = require('express').Router();
const quotes = ['JPY', 'USD', 'EUR', 'SGD', 'THB', 'KRW'];
const url = 'https://api.frankfurter.dev/v2/rates?base=PHP&quotes=' + quotes.join(',');
let cached, pending;
async function getRates() {
  if (cached && Date.now() - cached.fetchedAt < 3600000) return cached;
  if (!pending)
    pending = (async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error('Frankfurter unavailable');
      const rows = await response.json(),
        rates = { PHP: 1 },
        dates = {};
      for (const row of rows)
        if (quotes.includes(row.quote) && Number.isFinite(row.rate) && row.rate > 0) {
          rates[row.quote] = row.rate;
          dates[row.quote] = row.date;
        }
      if (!quotes.every((code) => rates[code])) throw new Error('Incomplete rates');
      cached = {
        base: 'PHP',
        rates,
        dates,
        date: Object.values(dates).sort()[0],
        source: 'Frankfurter v2',
        fetchedAt: Date.now(),
      };
      return cached;
    })().finally(() => (pending = null));
  return pending;
}
router.get('/rates', async (req, res) => {
  try {
    res.json(await getRates());
  } catch (e) {
    res.status(502).json({ message: 'Unable to retrieve exchange rates' });
  }
});
router.get('/convert', async (req, res) => {
  const from = req.query.from,
    to = req.query.to,
    amount = Number(req.query.amount);
  if (
    !['PHP', ...quotes].includes(from) ||
    !['PHP', ...quotes].includes(to) ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > 1e12
  )
    return res.status(400).json({ message: 'Invalid currency or amount.' });
  try {
    const data = from === to ? null : await getRates();
    const rate = data ? data.rates[to] / data.rates[from] : 1;
    res.json({
      from,
      to,
      amount,
      rate,
      converted: Number((amount * rate).toFixed(2)),
      date: data?.date || null,
    });
  } catch (e) {
    res.status(502).json({ message: 'Unable to retrieve exchange rates' });
  }
});
module.exports = router;
