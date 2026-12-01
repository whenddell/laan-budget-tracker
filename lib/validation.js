const ALLOWED_KINDS = new Set(['income', 'expense']);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}
function amount(value, max = 1000000000) {
  const number = typeof value === 'number' || typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  return Number.isFinite(number) && number > 0 && number <= max && Math.abs(Math.round(number * 100) - number * 100) < 0.000001
    ? Math.round(number * 100) / 100 : null;
}
function text(value, max = 120) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function transactionInput(body) {
  const kind = body?.kind;
  const cost = amount(body?.amount);
  const category = text(body?.category, 50);
  const note = text(body?.note, 250);
  const occurred_on = body?.occurred_on;
  if (!ALLOWED_KINDS.has(kind) || cost === null || !category || category.length > 50 || !isDate(occurred_on)) {
    return { error: 'Enter a valid type, positive amount, category, and date (YYYY-MM-DD).' };
  }
  return { value: { kind, amount: cost, category, note, occurred_on } };
}
function tripInput(body) {
  const destination = text(body?.destination, 100);
  const currency = text(body?.currency, 3).toUpperCase();
  const budget_php = amount(body?.budget_php);
  const start_date = body?.start_date || null;
  if (!destination || !/^[A-Z]{3}$/.test(currency) || budget_php === null || start_date && !isDate(start_date)) {
    return { error: 'Enter a destination, 3-letter currency code, positive budget, and valid optional date.' };
  }
  return { value: { destination, currency, budget_php, start_date } };
}
function budgetInput(body) {
  const monthly_limit = amount(body?.monthly_limit);
  return monthly_limit === null ? { error: 'Enter a positive monthly budget.' } : { value: { monthly_limit } };
}
module.exports = { amount, isDate, transactionInput, tripInput, budgetInput };
