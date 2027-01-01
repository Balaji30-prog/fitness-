/* ==========================================================================
   FITZONE — Admin Portal Client Logic
   Strict authenticated API client (uses HttpOnly cookie from /api/auth/login)
   ========================================================================== */

(function () {
  'use strict';

  const API_BASE = '/api';

  const state = {
    admin: null,
    registrations: [],
    enquiries: []
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr.replace(' ', 'T') + (dateStr.includes('T') ? '' : 'Z'));
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function showToast(message) {
    const wrap = document.getElementById('toast-container');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function showFeedback(el, type, msg) {
    if (!el) return;
    el.className = `form-feedback is-visible is-${type}`;
    el.textContent = msg;
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {})
      },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== '/auth/login') {
      showLoginView();
      throw new Error('Session expired. Please sign in again.');
    }
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function showLoginView() {
    document.getElementById('login-view').classList.remove('hidden');
    document.getElementById('dashboard-view').classList.add('hidden');
  }

  function showDashboardView(admin) {
    state.admin = admin;
    document.getElementById('login-view').classList.add('hidden');
    document.getElementById('dashboard-view').classList.remove('hidden');
    document.getElementById('admin-user-label').textContent = admin.email;
    document.getElementById('default-password-banner').classList.toggle('is-visible', Boolean(admin.isDefaultPassword));
  }

  function switchTab(tabName) {
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      const active = tab.dataset.tab === tabName;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('is-active', panel.id === `panel-${tabName}`);
    });
  }

  function openModal(title, html) {
    const modal = document.getElementById('admin-record-modal');
    document.getElementById('admin-modal-title').textContent = title;
    document.getElementById('admin-modal-body').innerHTML = html;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
  }

  function closeModal() {
    const modal = document.getElementById('admin-record-modal');
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
  }

  async function loadStats() {
    const data = await apiFetch('/admin/stats');
    const emailStatus = document.getElementById('member-email-status');
    if (emailStatus) {
      const status = data.emailStatus;
      emailStatus.textContent = status?.memberConfirmationConfigured
        ? 'Registration confirmation emails are enabled.'
        : 'Registration emails are disabled. Complete the server email setup. Missing settings: ' +
          (status?.memberConfirmationMissing || []).join(', ');
    }
    document.getElementById('kpi-reg-total').textContent = data.registrations.total;
    document.getElementById('kpi-reg-pending').textContent = `${data.registrations.pending} pending review`;
    document.getElementById('kpi-reg-active').textContent = data.registrations.active;
    document.getElementById('kpi-enq-total').textContent = data.enquiries.total;
    document.getElementById('kpi-enq-new').textContent = `${data.enquiries.new} new enquiries`;
    document.getElementById('kpi-enq-converted').textContent = data.enquiries.converted;

    const auditWrap = document.getElementById('audit-list');
    if (!data.recentActivity.length) {
      auditWrap.innerHTML = '<div class="empty-state">No recent activity yet.</div>';
    } else {
      auditWrap.innerHTML = data.recentActivity
        .map(
          (a) => `
          <div class="audit-item">
            <div class="audit-item__meta">
              <span>${escapeHtml(a.action.replace(/_/g, ' '))}</span>
              <span>${escapeHtml(formatDate(a.created_at))}</span>
            </div>
            <div style="color:var(--color-text-secondary);">${escapeHtml(a.details || `${a.entity_type} ${a.entity_id}`)}</div>
          </div>
        `
        )
        .join('');
    }
  }

  async function loadRegistrations() {
    const q = document.getElementById('reg-search').value.trim();
    const status = document.getElementById('reg-filter-status').value;
    const plan = document.getElementById('reg-filter-plan').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);
    if (plan) params.set('plan', plan);

    const data = await apiFetch(`/registrations?${params.toString()}`);
    state.registrations = data.items || [];
    const tbody = document.getElementById('reg-table-body');

    if (!state.registrations.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state">No online registrations match the current filters.</td></tr>';
      return;
    }

    tbody.innerHTML = state.registrations
      .map(
        (r) => `
        <tr>
          <td><span class="code-chip">${escapeHtml(r.registration_code)}</span></td>
          <td>
            <div style="font-weight:600;">${escapeHtml(r.full_name)}</div>
            <div style="font-size:0.78rem;color:var(--color-text-secondary);">${escapeHtml(r.email)} • ${escapeHtml(r.phone)}</div>
          </td>
          <td>${escapeHtml(r.membership_plan)}</td>
          <td>${escapeHtml(r.preferred_start_date || 'Flexible')}</td>
          <td><span class="status-pill status-pill--${escapeHtml(r.status)}">${escapeHtml(r.status)}</span></td>
          <td><span class="status-pill status-pill--${escapeHtml(r.payment_status)}">${escapeHtml(r.payment_status)}</span></td>
          <td style="white-space:nowrap;">${escapeHtml(formatDate(r.created_at))}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn--ghost btn--sm" data-edit-reg="${r.id}">Manage</button>
              <button type="button" class="btn btn--ghost btn--sm" style="color:var(--color-danger);" data-del-reg="${r.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    tbody.querySelectorAll('[data-edit-reg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = state.registrations.find((x) => x.id === Number(btn.dataset.editReg));
        if (rec) openRegEditor(rec);
      });
    });

    tbody.querySelectorAll('[data-del-reg]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.delReg);
        if (!confirm('Delete this online registration permanently?')) return;
        await apiFetch(`/registrations/${id}`, { method: 'DELETE' });
        showToast('Registration deleted.');
        refreshAll();
      });
    });
  }

  function openRegEditor(rec) {
    openModal(
      `Registration ${rec.registration_code}`,
      `
        <div style="display:grid;gap:0.45rem;margin-bottom:1.2rem;font-size:0.9rem;color:#D2D8D2;">
          <div><strong>Name:</strong> ${escapeHtml(rec.full_name)}</div>
          <div><strong>Phone:</strong> ${escapeHtml(rec.phone)}</div>
          <div><strong>Email:</strong> ${escapeHtml(rec.email)}</div>
          <div><strong>Plan:</strong> ${escapeHtml(rec.membership_plan)} (${rec.duration_months} mo)</div>
          <div><strong>Goal:</strong> ${escapeHtml(rec.fitness_goal)}</div>
          <div><strong>Emergency Contact:</strong> ${escapeHtml(rec.emergency_contact || 'Not provided')}</div>
          <div><strong>Health / Injury Note:</strong> ${escapeHtml(rec.medical_note || 'None provided')}</div>
        </div>
        <form id="edit-reg-form">
          <div class="form-grid" style="margin-bottom:1rem;">
            <div class="form-group">
              <label class="form-label" for="er-status">Membership Status</label>
              <select class="form-select" id="er-status" name="status">
                ${['pending', 'contacted', 'active', 'cancelled']
                  .map((s) => `<option value="${s}" ${rec.status === s ? 'selected' : ''}>${s.toUpperCase()}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="er-payment">Payment Verification</label>
              <select class="form-select" id="er-payment" name="paymentStatus">
                ${['unpaid', 'verified', 'waived']
                  .map((p) => `<option value="${p}" ${rec.payment_status === p ? 'selected' : ''}>${p.toUpperCase()}</option>`)
                  .join('')}
              </select>
            </div>
            <div class="form-group form-group--full">
              <label class="form-label" for="er-notes">Admin Notes</label>
              <textarea class="form-textarea" id="er-notes" name="adminNotes">${escapeHtml(rec.admin_notes)}</textarea>
            </div>
          </div>
          <div style="display:flex;gap:0.7rem;">
            <button type="submit" class="btn btn--primary">Save Changes</button>
            <button type="button" class="btn btn--secondary" id="er-cancel">Cancel</button>
          </div>
        </form>
      `
    );

    document.getElementById('er-cancel').addEventListener('click', closeModal);
    document.getElementById('edit-reg-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch(`/registrations/${rec.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: e.target.status.value,
          paymentStatus: e.target.paymentStatus.value,
          adminNotes: e.target.adminNotes.value
        })
      });
      closeModal();
      showToast('Registration updated.');
      refreshAll();
    });
  }

  async function loadEnquiries() {
    const q = document.getElementById('enq-search').value.trim();
    const status = document.getElementById('enq-filter-status').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);

    const data = await apiFetch(`/enquiries?${params.toString()}`);
    state.enquiries = data.items || [];
    const tbody = document.getElementById('enq-table-body');

    if (!state.enquiries.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">No enquiries match the current filters.</td></tr>';
      return;
    }

    tbody.innerHTML = state.enquiries
      .map(
        (enq) => `
        <tr>
          <td><span class="code-chip">${escapeHtml(enq.reference_code)}</span></td>
          <td>
            <div style="font-weight:600;">${escapeHtml(enq.full_name)}</div>
            <div style="font-size:0.78rem;color:var(--color-text-secondary);">${escapeHtml(enq.email)} • ${escapeHtml(enq.phone)}</div>
          </td>
          <td>${escapeHtml(enq.membership_plan)}</td>
          <td>${escapeHtml(enq.fitness_goal)}</td>
          <td><span class="status-pill status-pill--${escapeHtml(enq.status)}">${escapeHtml(enq.status)}</span></td>
          <td style="white-space:nowrap;">${escapeHtml(formatDate(enq.created_at))}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn--ghost btn--sm" data-edit-enq="${enq.id}">Manage</button>
              <button type="button" class="btn btn--ghost btn--sm" style="color:var(--color-danger);" data-del-enq="${enq.id}">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    tbody.querySelectorAll('[data-edit-enq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = state.enquiries.find((x) => x.id === Number(btn.dataset.editEnq));
        if (rec) openEnqEditor(rec);
      });
    });

    tbody.querySelectorAll('[data-del-enq]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.delEnq);
        if (!confirm('Delete this enquiry permanently?')) return;
        await apiFetch(`/enquiries/${id}`, { method: 'DELETE' });
        showToast('Enquiry deleted.');
        refreshAll();
      });
    });
  }

  function openEnqEditor(rec) {
    openModal(
      `Enquiry ${rec.reference_code}`,
      `
        <div style="display:grid;gap:0.45rem;margin-bottom:1.2rem;font-size:0.9rem;color:#D2D8D2;">
          <div><strong>Name:</strong> ${escapeHtml(rec.full_name)}</div>
          <div><strong>Phone:</strong> ${escapeHtml(rec.phone)}</div>
          <div><strong>Email:</strong> ${escapeHtml(rec.email)}</div>
          <div><strong>Interested Plan:</strong> ${escapeHtml(rec.membership_plan)}</div>
          <div><strong>Goal:</strong> ${escapeHtml(rec.fitness_goal)}</div>
          <div><strong>Message:</strong> ${escapeHtml(rec.message || 'No message provided')}</div>
        </div>
        <form id="edit-enq-form">
          <div class="form-group" style="margin-bottom:0.95rem;">
            <label class="form-label" for="ee-status">Enquiry Status</label>
            <select class="form-select" id="ee-status" name="status">
              ${['new', 'contacted', 'converted', 'closed']
                .map((s) => `<option value="${s}" ${rec.status === s ? 'selected' : ''}>${s.toUpperCase()}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-group" style="margin-bottom:1.15rem;">
            <label class="form-label" for="ee-notes">Follow-Up Notes</label>
            <textarea class="form-textarea" id="ee-notes" name="adminNotes">${escapeHtml(rec.admin_notes)}</textarea>
          </div>
          <div style="display:flex;gap:0.7rem;">
            <button type="submit" class="btn btn--primary">Save Changes</button>
            <button type="button" class="btn btn--secondary" id="ee-cancel">Cancel</button>
          </div>
        </form>
      `
    );

    document.getElementById('ee-cancel').addEventListener('click', closeModal);
    document.getElementById('edit-enq-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await apiFetch(`/enquiries/${rec.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: e.target.status.value,
          adminNotes: e.target.adminNotes.value
        })
      });
      closeModal();
      showToast('Enquiry updated.');
      refreshAll();
    });
  }

  async function refreshAll() {
    try {
      await Promise.all([loadStats(), loadRegistrations(), loadEnquiries()]);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function init() {
    // Tabs
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });
    document.getElementById('jump-security-tab')?.addEventListener('click', () => switchTab('security'));

    // Modal close
    document.getElementById('admin-modal-close')?.addEventListener('click', closeModal);
    document.getElementById('admin-record-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'admin-record-modal') closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    // Filters
    let regTimer;
    document.getElementById('reg-search')?.addEventListener('input', () => {
      clearTimeout(regTimer);
      regTimer = setTimeout(() => loadRegistrations().catch((e) => showToast(e.message)), 220);
    });
    document.getElementById('reg-filter-status')?.addEventListener('change', () => loadRegistrations().catch((e) => showToast(e.message)));
    document.getElementById('reg-filter-plan')?.addEventListener('change', () => loadRegistrations().catch((e) => showToast(e.message)));
    document.getElementById('reg-refresh-btn')?.addEventListener('click', refreshAll);

    let enqTimer;
    document.getElementById('enq-search')?.addEventListener('input', () => {
      clearTimeout(enqTimer);
      enqTimer = setTimeout(() => loadEnquiries().catch((e) => showToast(e.message)), 220);
    });
    document.getElementById('enq-filter-status')?.addEventListener('change', () => loadEnquiries().catch((e) => showToast(e.message)));
    document.getElementById('enq-refresh-btn')?.addEventListener('click', refreshAll);

    // Login Form
    document.getElementById('admin-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('login-submit-btn');
      const feedback = document.getElementById('login-feedback');
      feedback.className = 'form-feedback';
      btn.disabled = true;
      btn.textContent = 'Signing in...';
      try {
        const data = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email: e.target.email.value.trim(),
            password: e.target.password.value
          })
        });
        showDashboardView(data.admin);
        e.target.password.value = '';
        await refreshAll();
      } catch (err) {
        showFeedback(feedback, 'error', err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    });

    // Logout
    document.getElementById('logout-btn')?.addEventListener('click', async () => {
      try {
        await apiFetch('/auth/logout', { method: 'POST' });
      } catch {
        // ignore logout error
      }
      showLoginView();
      showToast('Signed out.');
    });

    // Change Password
    document.getElementById('change-password-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const feedback = document.getElementById('cp-feedback');
      const currentPassword = document.getElementById('cp-current').value;
      const newPassword = document.getElementById('cp-new').value;
      const confirmPassword = document.getElementById('cp-confirm').value;

      if (newPassword.length < 8) {
        showFeedback(feedback, 'error', 'New password must be at least 8 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        showFeedback(feedback, 'error', 'New password and confirmation do not match.');
        return;
      }

      try {
        await apiFetch('/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword })
        });
        showFeedback(feedback, 'success', 'Password updated successfully.');
        document.getElementById('default-password-banner').classList.remove('is-visible');
        e.target.reset();
        await loadStats();
      } catch (err) {
        showFeedback(feedback, 'error', err.message);
      }
    });

    // Check existing session
    try {
      const me = await apiFetch('/auth/me');
      showDashboardView(me.admin);
      await refreshAll();
    } catch {
      showLoginView();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
