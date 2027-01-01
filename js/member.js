'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const panels = ['login', 'signup', 'recovery', 'finish', 'dashboard'];
  let verification = null;
  function panel(name) {
    panels.forEach(p => { $(p + '-panel').hidden = p !== name; });
    feedback('');
  }
  function feedback(message, error = false) {
    const el = $('feedback');
    el.textContent = message;
    el.hidden = !message;
    el.classList.toggle('error', error);
  }
  async function api(route, body) {
    const response = await fetch('/api/member/' + route, body === undefined ? { credentials: 'same-origin' } : {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
    return data;
  }
  async function dashboard() {
    const profile = await api('profile');
    $('welcome').textContent = 'Welcome, ' + profile.name;
    $('member-email').textContent = profile.email;
    const list = $('requests');
    list.replaceChildren();
    if (!profile.registrations.length) list.textContent = 'No membership requests yet.';
    profile.registrations.forEach(r => {
      const row = document.createElement('div');
      row.className = 'request';
      row.textContent = `${r.plan} · ${r.status} · ${r.reference}`;
      list.append(row);
    });
    panel('dashboard');
  }
  function bind(formId, action) {
    $(formId).addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const button = form.querySelector('button[type=submit]');
      button.disabled = true;
      feedback('');
      try { await action(Object.fromEntries(new FormData(form))); }
      catch (error) { feedback(error.message || 'Please try again.', true); }
      finally { button.disabled = false; }
    });
  }
  document.querySelectorAll('[data-panel]').forEach(button => button.addEventListener('click', () => panel(button.dataset.panel)));
  bind('login-form', async data => { await api('login', data); $('login-form').reset(); await dashboard(); });
  bind('signup-form', async data => {
    await api('request-link', data);
    $('signup-form').reset();
    feedback('Check your email for a link to set your password.');
  });
  bind('recovery-form', async data => {
    await api('request-link', { ...data, recovery: true });
    $('recovery-form').reset();
    feedback('If this account exists, a reset link has been emailed.');
  });
  bind('finish-form', async data => {
    if (!verification) throw new Error('Request a new password link.');
    if (data.password !== data.confirm) throw new Error('Passwords do not match.');
    await api('finish', { ...verification, password: data.password });
    verification = null;
    $('finish-form').reset();
    await dashboard();
  });
  $('logout').addEventListener('click', async () => {
    try { await api('logout', {}); panel('login'); }
    catch (error) { feedback(error.message, true); }
  });
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.has('verify') && hash.has('email')) {
    verification = { token: hash.get('verify'), email: hash.get('email') };
    history.replaceState(null, '', location.pathname);
    panel('finish');
  } else {
    panel('login');
    dashboard().catch(() => {});
  }
})();
