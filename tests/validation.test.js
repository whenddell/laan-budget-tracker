
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

const {
  transactionInput,
  tripInput,
  budgetInput,
  isDate
} = require('../lib/validation');

const app = require('../server');

// ============================================
// TRANSACTION VALIDATION TESTS
// ============================================

test('transaction validation accepts a valid expense', () => {
  const input = {
    kind: 'expense',
    amount: 125.5,
    category: 'Food',
    note: 'Lunch',
    occurred_on: '2026-12-01'
  };

  const result = transactionInput(input);

  assert.deepEqual(result.value, input);
});

test('rejects negative amounts, invalid dates, and missing fields', () => {
  const negativeAmount = transactionInput({
    kind: 'expense',
    amount: -1,
    category: 'Food',
    occurred_on: '2026-12-01'
  });

  const invalidType = transactionInput({
    kind: 'other',
    amount: 1,
    category: 'Food',
    occurred_on: '2026-12-01'
  });

  const invalidTrip = tripInput({
    destination: 'Japan',
    currency: 'JPY',
    budget_php: 0
  });

  const invalidBudget = budgetInput({
    monthly_limit: -1
  });

  assert.ok(negativeAmount.error);
  assert.ok(invalidType.error);
  assert.equal(isDate('2026-02-30'), false);
  assert.ok(invalidTrip.error);
  assert.ok(invalidBudget.error);
});

// ============================================
// TRIP AND BUDGET VALIDATION TESTS
// ============================================

test('accepts a valid trip and monthly budget', () => {
  const trip = tripInput({
    destination: 'Tokyo',
    currency: 'jpy',
    budget_php: 50000
  });

  const budget = budgetInput({
    monthly_limit: 15000
  });

  assert.equal(trip.value.currency, 'JPY');
  assert.equal(budget.value.monthly_limit, 15000);
});

// ============================================
// HEALTH ENDPOINT INTEGRATION TEST
// ============================================

test('health endpoint is public and responds 200', async () => {
  const server = app.listen(0, '127.0.0.1');

  try {
    // Wait for the server to finish starting.
    if (!server.listening) {
      await once(server, 'listening');
    }

    // Retrieve the dynamically assigned test port.
    const address = server.address();

    assert.ok(address, 'Server must have a listening address');

    const url = `http://127.0.0.1:${address.port}/api/health`;

    // Send an HTTP request to the health endpoint.
    const response = await fetch(url);

    // Verify HTTP status.
    assert.equal(response.status, 200);

    // Verify the response body.
    const data = await response.json();

    assert.equal(data.status, 'ok');

  } finally {
    // Close the server after testing.
    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });
    }
  }
});
