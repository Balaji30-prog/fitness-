/* ==========================================================================
   FITZONE — Enquiry & Online Registration Service Layer
   Works seamlessly with the built-in Node.js + SQLite backend (`/api/*`),
   honestly falls back to demo mode on static-only hosts (GitHub Pages/Netlify),
   and is cleanly structured for future Supabase integration.
   ========================================================================== */

(function () {
  'use strict';

  const config = window.FITZONE_CONFIG || {};
  const API_BASE = (config.api && config.api.baseUrl) || '/api';

  let backendOnline = false;
  let checkedOnce = false;

  async function checkBackendHealth(force = false) {
    if (checkedOnce && !force) return backendOnline;
    checkedOnce = true;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(`${API_BASE}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      clearTimeout(timeout);
      backendOnline = res.ok;
    } catch {
      backendOnline = false;
    }
    return backendOnline;
  }

  async function submitEnquiry(payload) {
    const isOnline = await checkBackendHealth();
    if (!isOnline) {
      return {
        delivered: false,
        mode: 'demo',
        message:
          'Demo preview only: Your form passed client-side validation, but the enquiry was NOT delivered because the backend server is not currently connected. Start `node server/server.js` (or connect Supabase) to store enquiries.'
      };
    }

    const res = await fetch(`${API_BASE}/enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Could not save enquiry. Please check your details.');
      err.status = res.status;
      err.fields = data.fields || null;
      throw err;
    }

    return {
      delivered: true,
      mode: 'live',
      referenceCode: data.referenceCode,
      message: data.message || 'Your enquiry has been stored successfully.'
    };
  }

  async function submitRegistration(payload) {
    const isOnline = await checkBackendHealth();
    if (!isOnline) {
      return {
        delivered: false,
        mode: 'demo',
        message:
          'Demo preview only: Your registration details passed validation, but were NOT stored because no backend server is reachable. Start `node server/server.js` to enable live SQLite registration storage.'
      };
    }

    const res = await fetch(`${API_BASE}/registrations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Could not complete registration. Please try again.');
      err.status = res.status;
      err.fields = data.fields || null;
      throw err;
    }

    return {
      delivered: true,
      mode: 'live',
      registrationCode: data.registrationCode,
      status: data.status,
      message: data.message || 'Online registration stored successfully.'
    };
  }

  window.FITZONE_ENQUIRY_SERVICE = {
    checkBackendHealth,
    isBackendOnline: () => backendOnline,
    submitEnquiry,
    submitRegistration
  };
})();
