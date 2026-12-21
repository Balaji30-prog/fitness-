/* ==========================================================================
   FITZONE — Main Application Bootstrapper
   Renders config-driven sections, scroll reveals, WhatsApp logic, fallbacks
   ========================================================================== */

(function () {
  'use strict';

  const config = window.FITZONE_CONFIG;
  const icon = window.FITZONE_ICON;

  function buildFallbackSvgDataUri(label = 'FITZONE') {
    const safeLabel = String(label).replace(/[<>&"']/g, '').toUpperCase().slice(0, 26);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
      <rect width="800" height="600" fill="#111511"/>
      <path d="M0 150h800M0 300h800M0 450h800M200 0v600M400 0v600M600 0v600" stroke="#1E241E" stroke-width="1"/>
      <rect x="340" y="255" width="120" height="4" fill="#B6FF00"/>
      <text x="400" y="295" text-anchor="middle" fill="#FFFFFF" font-family="Arial, sans-serif" font-weight="700" font-size="24" letter-spacing="4">${safeLabel}</text>
      <text x="400" y="328" text-anchor="middle" fill="#A5ADA5" font-family="Arial, sans-serif" font-size="14" letter-spacing="2">IMAGE PREVIEW UNAVAILABLE</text>
    </svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function bindImageFallbacks(scope = document) {
    scope.querySelectorAll('img').forEach((img) => {
      if (img.dataset.fallbackBound === '1') return;
      img.dataset.fallbackBound = '1';
      img.addEventListener('error', () => {
        if (img.dataset.fallbackApplied === '1') return;
        img.dataset.fallbackApplied = '1';
        const label = img.dataset.fallbackLabel || 'FITZONE';
        img.src = buildFallbackSvgDataUri(label);
      });
    });
  }

  function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function renderStats() {
    const grid = document.getElementById('stats-grid');
    if (!grid) return;

    grid.innerHTML = config.stats
      .map((s) => {
        const hasNum = typeof s.numericValue === 'number' && Number.isFinite(s.numericValue);
        return `
          <div class="stat-card reveal">
            <div class="stat-card__top">
              <div class="stat-card__value ${hasNum ? '' : 'is-placeholder'}" ${hasNum ? `data-counter-target="${s.numericValue}" data-counter-suffix="${s.suffix || ''}"` : ''}>
                ${hasNum ? `0${s.suffix || ''}` : s.placeholder}
              </div>
              <span class="stat-card__icon">${icon(s.icon)}</span>
            </div>
            <div class="stat-card__label">${s.label}</div>
          </div>
        `;
      })
      .join('');
  }

  function animateCounters() {
    const counters = document.querySelectorAll('[data-counter-target]');
    if (!counters.length || !('IntersectionObserver' in window)) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          observer.unobserve(el);
          const target = Number(el.dataset.counterTarget);
          const suffix = el.dataset.counterSuffix || '';
          if (prefersReduced) {
            el.textContent = `${target.toLocaleString()}${suffix}`;
            return;
          }
          const duration = 1200;
          const start = performance.now();
          const tick = (now) => {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            el.textContent = `${Math.round(target * eased).toLocaleString()}${suffix}`;
            if (progress < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
      },
      { threshold: 0.35 }
    );
    counters.forEach((el) => observer.observe(el));
  }

  function renderAboutBenefits() {
    const list = document.getElementById('about-benefits');
    if (!list) return;
    list.innerHTML = config.aboutBenefits
      .map((item) => `<li class="benefit-item">${icon('check')}<span>${item}</span></li>`)
      .join('');
  }

  function renderFacilities() {
    const grid = document.getElementById('facilities-grid');
    if (!grid) return;
    grid.innerHTML = config.facilities
      .map(
        (f, i) => `
        <article class="facility-card reveal reveal-delay-${(i % 3) + 1}">
          <img class="facility-card__img" src="${f.image}" alt="${f.alt}" loading="lazy" width="600" height="450">
          <div class="facility-card__overlay"></div>
          <span class="facility-card__icon">${icon(f.icon)}</span>
          <div class="facility-card__content">
            <span class="facility-card__num">${f.num}</span>
            <h3 class="facility-card__title">${f.name}</h3>
            <p class="facility-card__desc">${f.description}</p>
          </div>
        </article>
      `
      )
      .join('');
  }

  function renderMemberships() {
    const grid = document.getElementById('pricing-grid');
    if (!grid) return;
    grid.innerHTML = config.memberships
      .map(
        (m, i) => `
        <article class="pricing-card ${m.featured ? 'pricing-card--featured' : ''} reveal reveal-delay-${i + 1}">
          ${m.badge ? `<span class="badge badge--accent pricing-card__badge">${m.badge}</span>` : ''}
          <h3 class="pricing-card__name">${m.name}</h3>
          <div class="pricing-card__duration">${m.duration}</div>
          <div class="pricing-card__price-wrap">
            <div class="pricing-card__price">${m.price}</div>
            <div class="pricing-card__price-note">${m.priceNote}</div>
          </div>
          <ul class="pricing-features">
            ${m.features.map((feat) => `<li>${icon('check')}<span>${feat}</span></li>`).join('')}
          </ul>
          <div class="pricing-card__actions">
            <button type="button" class="btn ${m.featured ? 'btn--primary' : 'btn--secondary'} btn--full" data-select-plan="${m.name}">
              Join Now
            </button>
            <button type="button" class="btn btn--ghost btn--sm btn--full" data-open-registration data-plan="${m.name}">
              Register Online
            </button>
          </div>
        </article>
      `
      )
      .join('');

    grid.querySelectorAll('[data-select-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.FITZONE_CONTACT.selectPlanInEnquiry(btn.dataset.selectPlan);
      });
    });
  }

  function renderTrainers() {
    const grid = document.getElementById('trainers-grid');
    if (!grid) return;
    grid.innerHTML = config.trainers
      .map(
        (t, i) => `
        <article class="trainer-card reveal reveal-delay-${(i % 4) + 1}">
          <div class="trainer-card__media">
            <img class="trainer-card__img" src="${t.image}" alt="${t.alt}" loading="lazy" width="480" height="640">
            <div class="trainer-card__shade"></div>
            <span class="trainer-card__exp">${t.experience}</span>
          </div>
          <div class="trainer-card__body">
            <h3 class="trainer-card__name">${t.name}</h3>
            <div class="trainer-card__role">${t.designation}</div>
            <p class="trainer-card__bio">${t.bio}</p>
            <div class="trainer-tags">
              ${t.specialities.map((sp) => `<span class="trainer-tag">${sp}</span>`).join('')}
            </div>
            <div class="trainer-card__foot">
              <button type="button" class="btn btn--secondary btn--sm" style="flex:1;" data-enquire-trainer="${t.name}">
                Enquire Now
              </button>
              <div class="trainer-socials">
                ${
                  t.instagram
                    ? `<a class="social-icon-btn" href="${t.instagram}" target="_blank" rel="noopener noreferrer" aria-label="${t.name} Instagram">${icon('instagram')}</a>`
                    : `<button type="button" class="social-icon-btn" data-social-unconfigured aria-label="Instagram link not configured">${icon('instagram')}</button>`
                }
              </div>
            </div>
          </div>
        </article>
      `
      )
      .join('');

    grid.querySelectorAll('[data-enquire-trainer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.enquireTrainer;
        const msgField = document.getElementById('contact-message');
        if (msgField) {
          msgField.value = `Hello FITZONE, I would like to enquire about personal training sessions with ${name}.`;
        }
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => document.getElementById('contact-name')?.focus({ preventScroll: true }), 450);
      });
    });

    grid.querySelectorAll('[data-social-unconfigured]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showToast('Social profile URL is not configured yet. Update it inside js/config.js.');
      });
    });
  }

  function populateContactAndFooter() {
    const c = config.contact;
    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    setEl('info-address', c.address);
    setEl('info-phone', c.phone);
    setEl('info-email', c.email);
    setEl('info-hours', c.hours);
    setEl('footer-address', c.address);
    setEl('footer-phone', c.phone);
    setEl('footer-email', c.email);
    setEl('footer-hours', c.hours);
    setEl('current-year', String(new Date().getFullYear()));

    // Map placeholder or configured embed
    const mapBox = document.getElementById('map-container');
    if (mapBox) {
      if (c.googleMapsEmbedUrl && c.googleMapsEmbedUrl.startsWith('https://')) {
        mapBox.innerHTML = `<iframe src="${c.googleMapsEmbedUrl}" title="FITZONE location map" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`;
      } else {
        mapBox.innerHTML = `
          <span style="color:var(--color-accent);">${icon('mapPin')}</span>
          <strong style="font-family:var(--font-ui);font-size:0.86rem;letter-spacing:0.1em;text-transform:uppercase;">Find FITZONE</strong>
          ${c.googleMapsUrl && c.googleMapsUrl.startsWith('https://') ? `<a class="btn btn--secondary btn--sm" href="${c.googleMapsUrl}" target="_blank" rel="noopener noreferrer">Open location in Google Maps</a>` : '<span style="font-size:0.82rem;max-width:34ch;">Visit us at the address above.</span>'}
        `;
      }
    }

    // Footer socials
    const socialsWrap = document.getElementById('footer-socials');
    if (socialsWrap) {
      socialsWrap.innerHTML = config.socials
        .map((s) =>
          s.url
            ? `<a class="social-icon-btn" href="${s.url}" target="_blank" rel="noopener noreferrer" aria-label="${s.label}">${icon(s.id)}</a>`
            : `<button type="button" class="social-icon-btn" data-social-unconfigured aria-label="${s.label} (not configured)">${icon(s.id)}</button>`
        )
        .join('');
      socialsWrap.querySelectorAll('[data-social-unconfigured]').forEach((btn) => {
        btn.addEventListener('click', () => {
          showToast('Configure social media links in js/config.js before publishing.');
        });
      });
    }

    // Legal modals
    const modal = document.getElementById('detail-modal');
    const title = document.getElementById('detail-modal-title');
    const body = document.getElementById('detail-modal-body');

    document.querySelectorAll('[data-legal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.legal;
        title.textContent = type === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions';
        body.innerHTML =
          type === 'privacy'
            ? `<p style="color:#D2D8D2;margin-bottom:0.9rem;">This privacy notice is an editable placeholder. Update it with your business legal policy before accepting public customer data in production.</p>
               <ul class="modal-list">
                 <li>${icon('check')}<span>Contact enquiries and online registrations submitted while the backend is running are stored locally in SQLite.</span></li>
                 <li>${icon('check')}<span>Only authenticated administrators can access, update, or export stored records.</span></li>
                 <li>${icon('check')}<span>No secret API keys or database credentials are exposed in frontend JavaScript.</span></li>
               </ul>`
            : `<p style="color:#D2D8D2;margin-bottom:0.9rem;">These terms are an editable placeholder. Confirm membership fees, cancellation rules, safety policies, and liability waivers with your legal advisor before launch.</p>
               <ul class="modal-list">
                 <li>${icon('check')}<span>Online registration submits a membership request; activation is confirmed by club staff.</span></li>
                 <li>${icon('check')}<span>Nutritional figures shown on this site are placeholders and not medical advice.</span></li>
                 <li>${icon('check')}<span>Train responsibly and seek professional guidance when starting new exercises.</span></li>
               </ul>`;
        window.FITZONE_MODALS.openModal(modal);
      });
    });
  }

  function initWhatsAppAndTop() {
    const waBtn = document.getElementById('whatsapp-btn');
    const waTooltip = document.getElementById('whatsapp-tooltip');
    const topBtn = document.getElementById('back-to-top');
    const rawNum = (config.contact.whatsappNumber || '').replace(/\D/g, '');

    if (waBtn) {
      if (rawNum.length >= 10) {
        const text = encodeURIComponent(config.contact.whatsappMessage);
        waBtn.href = `https://wa.me/${rawNum}?text=${text}`;
        waBtn.target = '_blank';
        waBtn.rel = 'noopener noreferrer';
        if (waTooltip) waTooltip.textContent = 'Chat with FITZONE on WhatsApp';
      } else {
        waBtn.href = '#';
        waBtn.classList.add('is-disabled');
        waBtn.setAttribute('aria-disabled', 'true');
        if (waTooltip) waTooltip.textContent = 'WhatsApp number not configured in js/config.js';
        waBtn.addEventListener('click', (e) => {
          e.preventDefault();
          showToast('Set contact.whatsappNumber in js/config.js to enable WhatsApp enquiries.');
        });
      }
    }

    if (topBtn) {
      const updateTop = () => {
        topBtn.classList.toggle('is-visible', window.scrollY > 520);
      };
      updateTop();
      window.addEventListener('scroll', updateTop, { passive: true });
      topBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  function initScrollReveals() {
    const els = document.querySelectorAll('.reveal');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    els.forEach((el) => observer.observe(el));
  }

  window.FITZONE_BIND_IMAGE_FALLBACKS = bindImageFallbacks;
  window.FITZONE_SHOW_TOAST = showToast;

  document.addEventListener('DOMContentLoaded', () => {
    renderStats();
    renderAboutBenefits();
    renderFacilities();
    renderMemberships();
    renderTrainers();
    populateContactAndFooter();

    if (window.FITZONE_INIT_NAV) window.FITZONE_INIT_NAV();
    if (window.FITZONE_INIT_INTERACTIVE) window.FITZONE_INIT_INTERACTIVE();
    if (window.FITZONE_INIT_GALLERY) window.FITZONE_INIT_GALLERY();
    if (window.FITZONE_CONTACT) window.FITZONE_CONTACT.init();

    initWhatsAppAndTop();
    bindImageFallbacks(document);
    initScrollReveals();
    animateCounters();
  });
})();
