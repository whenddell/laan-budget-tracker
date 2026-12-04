const $ = (id) => document.getElementById(id);
const validView = (v) => (['overview', 'transactions', 'plan-a-trip'].includes(v) ? v : 'overview');
const params = new URLSearchParams(location.search);
let signup = false,
  requestedView = validView(params.get('next')),
  user = null,
  busy = false,
  loaded = false,
  loading = null,
  visibleView = 'home',
  generation = 0,
  ratesStarted = false;
const dialog = $('auth-dialog');
function message(text, error = false) {
  $('auth-message').textContent = text;
  $('auth-message').className = error ? 'error' : '';
}
function mode(value) {
  signup = value;
  $('auth-title').textContent = signup ? 'Create your account' : 'Welcome back';
  $('auth-subtitle').textContent = signup
    ? 'Start tracking what matters.'
    : 'Sign in to manage your personal budget.';
  $('name-field').hidden = !signup;
  $('confirm-field').hidden = !signup;
  $('name').required = signup;
  $('confirm-password').required = signup;
  $('password').minLength = signup ? 8 : 1;
  $('password').autocomplete = signup ? 'new-password' : 'current-password';
  $('submit').textContent = signup ? 'Create account' : 'Sign in';
  $('switch-label').textContent = signup ? 'Already have an account?' : 'New to Laan?';
  $('switch').textContent = signup ? 'Sign in' : 'Create an account';
  message('');
}
function openAuth(value = false, view = 'overview') {
  if (busy) return;
  requestedView = validView(view);
  mode(value);
  if (!dialog.open) dialog.showModal();
}
function updateAccount() {
  $('account-placeholder').hidden = true;
  $('account-actions').setAttribute('aria-busy', 'false');
  for (const id of ['login-button', 'signup-button']) $(id).hidden = !!user;
  $('logout-button').hidden = !user;
  $('home-user').hidden = !user;
  $('profile-name').textContent = user?.name || '';
  $('get-started').firstChild.textContent = user ? 'Open my dashboard ' : 'Get started ';
}
async function checkSession() {
  try {
    const r = await fetch('/api/auth/me');
    user = r.ok ? await r.json() : null;
  } catch {
    user = null;
  }
  updateAccount();
  return user;
}
const ready = checkSession();
function show(view, writeHistory = true) {
  visibleView = view;
  $('home-view').hidden = view !== 'home';
  $('dashboard-view').hidden = view === 'home' || !loaded;
  $('dashboard-skeleton').hidden = view === 'home' || loaded;
  $('dashboard-error').hidden = true;
  document.querySelectorAll('#main-nav a').forEach((a) => {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  if (writeHistory) {
    const url = view === 'home' ? '/' : '/?view=' + view;
    if (location.pathname + location.search !== url) history.pushState(null, '', url);
  }
  if (view !== 'home' && loaded) renderView(view);
  window.scrollTo({ top: 0, behavior: 'instant' });
}
async function chooseView(view, register = false, writeHistory = true) {
  if (view === 'home') {
    show('home', writeHistory);
    return;
  }
  view = validView(view);
  await ready;
  if (!user) {
    openAuth(register, view);
    return;
  }
  show(view, writeHistory);
  if (loaded) {
    if (view === 'plan-a-trip' && !ratesStarted) {
      ratesStarted = true;
      fetchLiveRates();
    }
    return;
  }
  const epoch = generation;
  if (!loading) loading = loadDashboard(user);
  const pending = loading;
  try {
    await pending;
    if (epoch !== generation) return;
    loaded = true;
    if (visibleView !== 'home') {
      $('dashboard-skeleton').hidden = true;
      $('dashboard-view').hidden = false;
      renderView(visibleView);
      if (visibleView === 'plan-a-trip' && !ratesStarted) {
        ratesStarted = true;
        fetchLiveRates();
      }
    }
  } catch (e) {
    if (epoch === generation && visibleView !== 'home') {
      $('dashboard-skeleton').hidden = true;
      $('dashboard-error').hidden = false;
      $('dashboard-error-message').textContent = e.message;
    }
  } finally {
    if (loading === pending) loading = null;
  }
}
window.chooseView = chooseView;
function clearPrivateState() {
  generation++;
  loaded = false;
  loading = null;
  ratesStarted = false;
  state.transactions = [];
  state.trips = [];
  state.monthlyBudget = 0;
  state.activeTripId = null;
  state.ratesFromPHP = { PHP: 1 };
  state.rateDate = null;
}
window.handleSessionExpired = () => {
  const next = visibleView === 'home' ? 'overview' : visibleView;
  user = null;
  clearPrivateState();
  updateAccount();
  show('home');
  openAuth(false, next);
};
document.querySelectorAll('[data-view]').forEach((link) =>
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    chooseView(link.dataset.view, link.dataset.register === 'true');
  })
);
$('login-button').onclick = () => chooseView('overview');
$('signup-button').onclick = () => chooseView('overview', true);
$('get-started').onclick = () => chooseView('overview', true);
$('retry-dashboard').onclick = () => chooseView(visibleView);
window.addEventListener('popstate', () => {
  const view = new URLSearchParams(location.search).get('view');
  chooseView(view ? validView(view) : 'home', false, false);
});
$('close-auth').onclick = () => {
  if (!busy) dialog.close();
};
dialog.addEventListener('cancel', (e) => {
  if (busy) e.preventDefault();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && !busy) dialog.close();
});
dialog.addEventListener('close', () => {
  $('password').value = '';
  $('confirm-password').value = '';
  message('');
});
$('switch').onclick = () => {
  if (!busy) {
    $('password').value = '';
    $('confirm-password').value = '';
    mode(!signup);
  }
};
$('auth-form').onsubmit = async (e) => {
  e.preventDefault();
  if (busy) return;
  if (signup && $('password').value !== $('confirm-password').value) {
    message('Passwords do not match.', true);
    return;
  }
  busy = true;
  $('submit').disabled = $('switch').disabled = $('close-auth').disabled = true;
  message('Please wait…');
  try {
    const r = await fetch('/api/auth/' + (signup ? 'signup' : 'login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: $('name').value,
        email: $('email').value,
        password: $('password').value,
      }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(data.message);
    if (signup && !data.signedIn) {
      mode(false);
      $('password').value = '';
      $('confirm-password').value = '';
      message(data.message);
    } else {
      await checkSession();
      if (!user) throw Error('Unable to verify your session.');
      dialog.close();
      await chooseView(requestedView);
    }
  } catch (err) {
    message(err.message, true);
  } finally {
    busy = false;
    $('submit').disabled = $('switch').disabled = $('close-auth').disabled = false;
  }
};
$('logout-button').onclick = async () => {
  if (pendingActions) {
    notify('Please finish saving before signing out.');
    return;
  }
  const button = $('logout-button');
  button.disabled = true;
  try {
    if (loading) await loading.catch(() => {});
    const r = await fetch('/api/auth/logout', { method: 'POST' });
    if (!r.ok) throw Error('Unable to sign out.');
    user = null;
    clearPrivateState();
    updateAccount();
    show('home');
  } catch (e) {
    notify(e.message);
  } finally {
    button.disabled = false;
  }
};
if (params.get('view')) chooseView(validView(params.get('view')), false, false);
else if (params.get('auth') === 'login' || params.get('auth') === 'signup') {
  ready.then(() => {
    if (user) chooseView(requestedView);
    else openAuth(params.get('auth') === 'signup', requestedView);
  });
}
