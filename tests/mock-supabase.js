// In-memory Supabase double used ONLY by offline automated tests; not loaded by npm start.
const rows = { transactions: [], budgets: [], trips: [], trip_expenses: [] };
let seq = 0;
const users = new Map();
const tokens = new Map();
function session(user) {
  const token = 'token-' + user.id;
  tokens.set(token, user);
  return { access_token: token, refresh_token: 'refresh-' + user.id };
}
function client(token) {
  const owner = tokens.get(token)?.id;
  return {
    auth: {
      getUser: async (t) =>
        tokens.has(t) ? { data: { user: tokens.get(t) } } : { error: { message: 'Invalid token' } },
      signUp: async ({ email, password, options }) => {
        if (users.has(email)) return { error: { message: 'Duplicate account' } };
        const u = { id: 'user-' + ++seq, email, password, user_metadata: options.data };
        users.set(email, u);
        return { data: { user: u, session: session(u) } };
      },
      signInWithPassword: async ({ email, password }) => {
        const u = users.get(email);
        return u && u.password === password
          ? { data: { session: session(u) } }
          : { error: { message: 'Invalid login' } };
      },
      refreshSession: async () => ({ error: { message: 'No refresh' } }),
      admin: {
        signOut: async (t) => {
          tokens.delete(t);
          return { error: null };
        },
      },
    },
    from(table) {
      let mode = 'select',
        body,
        conditions = [],
        single = false,
        columns = '*';
      let q = {
        select(c = '*') {
          columns = c;
          return q;
        },
        order() {
          return q;
        },
        limit() {
          return q;
        },
        eq(k, v) {
          conditions.push([k, v]);
          return q;
        },
        insert(b) {
          mode = 'insert';
          body = b;
          return q;
        },
        upsert(b) {
          mode = 'upsert';
          body = b;
          return q;
        },
        update(b) {
          mode = 'update';
          body = b;
          return q;
        },
        delete() {
          mode = 'delete';
          return q;
        },
        single() {
          single = true;
          return q;
        },
        maybeSingle() {
          single = true;
          return q;
        },
        then(resolve, reject) {
          try {
            let list = rows[table],
              found = list.filter(
                (r) =>
                  r.user_id === owner && conditions.every(([k, v]) => String(r[k]) === String(v))
              );
            if (mode === 'insert') {
              if (body.user_id !== owner) throw Error('RLS');
              const row = { id: ++seq, ...body };
              if (row.trip_id) row.trip_id = Number(row.trip_id);
              list.push(row);
              found = [row];
            }
            if (mode === 'upsert') {
              let row = list.find(
                (r) => r.user_id === owner && r.month === body.month && r.year === body.year
              );
              if (row) Object.assign(row, body);
              else {
                row = { id: ++seq, ...body };
                list.push(row);
              }
              found = [row];
            }
            if (mode === 'update') found.forEach((r) => Object.assign(r, body));
            if (mode === 'delete') {
              rows[table] = list.filter((r) => !found.includes(r));
              if (table === 'trips')
                rows.trip_expenses = rows.trip_expenses.filter(
                  (e) => !found.some((t) => t.id === e.trip_id)
                );
            }
            let data = found.map((r) => ({
              ...r,
              ...(table === 'trips' && columns.includes('trip_expenses')
                ? {
                    trip_expenses: rows.trip_expenses.filter(
                      (e) => e.trip_id === r.id && e.user_id === owner
                    ),
                  }
                : {}),
            }));
            resolve({ data: single ? data[0] || null : data, error: null });
          } catch (e) {
            reject(e);
          }
        },
      };
      return q;
    },
  };
}
module.exports = client;
