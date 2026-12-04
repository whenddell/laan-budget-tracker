const { test } = require('node:test');
const assert = require('node:assert/strict');
const config = require.resolve('../config/supabase');
require.cache[config] = {
  id: config,
  filename: config,
  loaded: true,
  exports: require('./mock-supabase'),
};
const originalFetch = global.fetch;
global.fetch = (url, options) =>
  String(url).startsWith('https://api.frankfurter.dev/')
    ? Promise.resolve(
        new Response(
          JSON.stringify(
            ['JPY', 'USD', 'EUR', 'SGD', 'THB', 'KRW'].map((quote, i) => ({
              quote,
              rate: [2.5, 0.02, 0.016, 0.024, 0.6, 24][i],
              date: '2026-01-02',
            }))
          ),
          { status: 200 }
        )
      )
    : originalFetch(url, options);
const app = require('../server');
test('offline API integration: auth, validation, persistence, ownership, trips and currency', async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function req(path, method = 'GET', body, cookie = '') {
    const r = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return {
      status: r.status,
      data: await r.json(),
      cookie: r.headers
        .getSetCookie()
        .map((x) => x.split(';')[0])
        .join('; '),
    };
  }
  try {
    assert.equal((await req('/api/health')).status, 200);
    assert.equal((await req('/api/transactions')).status, 401);
    assert.equal(
      (await req('/api/auth/signup', 'POST', { name: 'A', email: 'invalid', password: 'x' }))
        .status,
      400
    );
    const a = await req('/api/auth/signup', 'POST', {
      name: 'Alice',
      email: 'a@example.test',
      password: 'password123',
    });
    assert.equal(a.status, 201);
    assert.ok(a.cookie.includes('laan_access'));
    const b = await req('/api/auth/signup', 'POST', {
      name: 'Bob',
      email: 'b@example.test',
      password: 'password123',
    });
    assert.equal(b.status, 201);
    assert.equal(
      (await req('/api/auth/login', 'POST', { email: 'a@example.test', password: 'wrong' })).status,
      401
    );
    const login = await req('/api/auth/login', 'POST', {
      email: 'a@example.test',
      password: 'password123',
    });
    assert.equal(login.status, 200);
    const c = login.cookie;
    assert.equal((await req('/api/auth/me', 'GET', null, c)).data.name, 'Alice');
    const tx = {
      type: 'expense',
      description: 'Lunch',
      category: 'Groceries & Food',
      amount: 150,
      date: '2026-01-02',
    };
    assert.equal((await req('/api/transactions', 'POST', { ...tx, amount: -1 }, c)).status, 400);
    const created = await req('/api/transactions', 'POST', tx, c);
    assert.equal(created.status, 201);
    const id = created.data.id;
    assert.equal((await req('/api/transactions', 'GET', null, c)).data.length, 1);
    assert.equal((await req('/api/transactions', 'GET', null, b.cookie)).data.length, 0);
    assert.equal((await req('/api/transactions/' + id, 'DELETE', null, b.cookie)).status, 404);
    assert.equal(
      (await req('/api/transactions/' + id, 'PUT', { ...tx, amount: 200 }, c)).data.amount,
      200
    );
    assert.equal(
      (await req('/api/budgets', 'POST', { amount: 1000, month: 1, year: 2026 }, c)).status,
      201
    );
    assert.equal(
      (await req('/api/budgets', 'POST', { amount: 2000, month: 1, year: 2026 }, c)).status,
      201
    );
    assert.equal((await req('/api/budgets', 'GET', null, c)).data.length, 1);
    const trip = await req(
      '/api/trips',
      'POST',
      {
        name: 'Japan',
        destination: 'Tokyo',
        travel_date: 'June 2027',
        currency: 'JPY',
        target_budget_php: 20000,
      },
      c
    );
    assert.equal(trip.status, 201);
    const tid = trip.data.id;
    assert.equal(
      (
        await req(
          '/api/trips/' + tid + '/expenses',
          'POST',
          { category: 'Food', description: 'Ramen', amount_local: 500 },
          b.cookie
        )
      ).status,
      404
    );
    const expense = await req(
      '/api/trips/' + tid + '/expenses',
      'POST',
      { category: 'Food', description: 'Ramen', amount_local: 500 },
      c
    );
    assert.equal(expense.status, 201);
    assert.equal((await req('/api/trips', 'GET', null, c)).data[0].trip_expenses.length, 1);
    assert.equal(
      (await req('/api/trips/' + tid + '/expenses/' + expense.data.id, 'DELETE', null, c)).status,
      200
    );
    assert.equal((await req('/api/trips/' + tid, 'DELETE', null, c)).status, 200);
    assert.equal((await req('/api/transactions/' + id, 'DELETE', null, c)).status, 200);
    assert.equal((await req('/api/database-test', 'GET', null, c)).status, 200);
    assert.equal(
      (await req('/api/currency/convert?from=JPY&to=PHP&amount=500')).data.converted,
      200
    );
    assert.equal((await req('/api/currency/convert?from=XYZ&to=PHP&amount=500')).status, 400);
    assert.equal((await req('/api/auth/logout', 'POST', {}, c)).status, 200);
    assert.equal((await req('/api/auth/me', 'GET', null, c)).status, 401);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
