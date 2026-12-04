const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
router.use(requireAuth);
const text = (v, max = 250) =>
  typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
const money = (v) =>
  typeof v === 'number' &&
  Number.isFinite(v) &&
  v > 0 &&
  v <= 9999999999.99 &&
  Math.abs(v * 100 - Math.round(v * 100)) < 0.0001;
const id = (v) => /^\d+$/.test(String(v)) && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const date = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const bad = (res, message = 'Invalid input.') => res.status(400).json({ message });
function result(res, r, status = 200) {
  if (r.error) {
    console.error(r.error.code, r.error.message);
    return res.status(500).json({ message: 'Database operation failed.' });
  }
  if (r.data === null) return res.status(404).json({ message: 'Record not found.' });
  return res.status(status).json(r.data);
}
function transaction(b) {
  if (
    !['income', 'expense'].includes(b.type) ||
    !money(b.amount) ||
    !text(b.description) ||
    !text(b.category, 100) ||
    !date(b.date)
  )
    return null;
  return {
    type: b.type,
    amount: b.amount,
    description: b.description.trim(),
    category: b.category.trim(),
    date: b.date,
    account: text(b.account, 100) ? b.account.trim() : null,
    icon: null,
  };
}
router.get('/transactions', async (req, res) =>
  result(
    res,
    await req.db
      .from('transactions')
      .select('*')
      .eq('user_id', req.user.id)
      .order('date', { ascending: false })
      .order('id', { ascending: false })
  )
);
router.post('/transactions', async (req, res) => {
  const b = transaction(req.body || {});
  if (!b) return bad(res, 'Invalid transaction data.');
  return result(
    res,
    await req.db
      .from('transactions')
      .insert({ ...b, user_id: req.user.id })
      .select()
      .single(),
    201
  );
});
router.put('/transactions/:id', async (req, res) => {
  const b = transaction(req.body || {});
  if (!id(req.params.id) || !b) return bad(res);
  return result(
    res,
    await req.db
      .from('transactions')
      .update(b)
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select()
      .maybeSingle()
  );
});
router.delete('/transactions/:id', async (req, res) => {
  if (!id(req.params.id)) return bad(res);
  return result(
    res,
    await req.db
      .from('transactions')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select('id')
      .maybeSingle()
  );
});
router.get('/budgets', async (req, res) =>
  result(res, await req.db.from('budgets').select('*').eq('user_id', req.user.id))
);
router.post('/budgets', async (req, res) => {
  const { amount, month, year } = req.body || {};
  if (
    !money(amount) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2200
  )
    return bad(res);
  return result(
    res,
    await req.db
      .from('budgets')
      .upsert({ user_id: req.user.id, amount, month, year }, { onConflict: 'user_id,month,year' })
      .select()
      .single(),
    201
  );
});
router.get('/trips', async (req, res) =>
  result(
    res,
    await req.db
      .from('trips')
      .select('*, trip_expenses(*)')
      .eq('user_id', req.user.id)
      .order('id', { ascending: false })
  )
);
router.post('/trips', async (req, res) => {
  const { name, destination, travel_date, currency, target_budget_php } = req.body || {};
  if (
    !text(name) ||
    !text(destination) ||
    !text(travel_date, 100) ||
    !['PHP', 'JPY', 'USD', 'EUR', 'SGD', 'THB', 'KRW'].includes(currency) ||
    !money(target_budget_php)
  )
    return bad(res);
  return result(
    res,
    await req.db
      .from('trips')
      .insert({
        name: name.trim(),
        destination: destination.trim(),
        travel_date: travel_date.trim(),
        currency,
        target_budget_php,
        user_id: req.user.id,
      })
      .select()
      .single(),
    201
  );
});
router.delete('/trips/:id', async (req, res) => {
  if (!id(req.params.id)) return bad(res);
  return result(
    res,
    await req.db
      .from('trips')
      .delete()
      .eq('id', req.params.id)
      .eq('user_id', req.user.id)
      .select('id')
      .maybeSingle()
  );
});
router.get('/trips/:id/expenses', async (req, res) => {
  if (!id(req.params.id)) return bad(res);
  return result(
    res,
    await req.db
      .from('trip_expenses')
      .select('*')
      .eq('trip_id', req.params.id)
      .eq('user_id', req.user.id)
  );
});
router.post('/trips/:id/expenses', async (req, res) => {
  const { category, description, amount_local } = req.body || {};
  if (!id(req.params.id) || !text(category, 100) || !text(description) || !money(amount_local))
    return bad(res);
  const t = await req.db
    .from('trips')
    .select('id')
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .maybeSingle();
  if (t.error || !t.data) return result(res, t);
  return result(
    res,
    await req.db
      .from('trip_expenses')
      .insert({
        trip_id: req.params.id,
        user_id: req.user.id,
        category: category.trim(),
        description: description.trim(),
        amount_local,
      })
      .select()
      .single(),
    201
  );
});
router.delete('/trips/:id/expenses/:expenseId', async (req, res) => {
  if (!id(req.params.id) || !id(req.params.expenseId)) return bad(res);
  return result(
    res,
    await req.db
      .from('trip_expenses')
      .delete()
      .eq('id', req.params.expenseId)
      .eq('trip_id', req.params.id)
      .eq('user_id', req.user.id)
      .select('id')
      .maybeSingle()
  );
});
router.get('/database-test', async (req, res) => {
  const r = await req.db.from('transactions').select('id').limit(1);
  if (r.error) return result(res, r);
  res.json({ message: 'Supabase connected successfully!' });
});
module.exports = router;
