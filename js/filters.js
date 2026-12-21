/* ==========================================================================
   FITZONE — Workout Filters, Nutrition Filters, Modals, Carousel & FAQ
   ========================================================================== */

(function () {
  'use strict';

  const icon = window.FITZONE_ICON;

  function openModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.add('is-open');
    modalEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    const closeBtn = modalEl.querySelector('.modal__close');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('is-open');
    modalEl.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal.is-open') && !document.querySelector('.mobile-drawer.is-open')) {
      document.body.classList.remove('no-scroll');
    }
    const video = modalEl.querySelector('video');
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  }

  function bindGlobalModals() {
    document.querySelectorAll('.modal').forEach((modal) => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal(modal);
      });
      modal.querySelectorAll('[data-modal-close]').forEach((btn) => {
        btn.addEventListener('click', () => closeModal(modal));
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openModals = document.querySelectorAll('.modal.is-open');
        openModals.forEach((m) => closeModal(m));
      }
    });
  }

  function initWorkoutFilters() {
    const config = window.FITZONE_CONFIG;
    const grid = document.getElementById('workouts-grid');
    const filterBar = document.getElementById('workout-filters');
    const modal = document.getElementById('detail-modal');
    const modalTitle = document.getElementById('detail-modal-title');
    const modalBody = document.getElementById('detail-modal-body');

    if (!grid || !filterBar) return;

    const renderCards = (category) => {
      const items =
        category === 'All'
          ? config.workouts
          : config.workouts.filter((w) => w.category === category);

      grid.innerHTML = items
        .map(
          (w, idx) => `
          <article class="program-card is-filtering-in" style="animation-delay:${idx * 50}ms">
            <div class="program-card__media">
              <img class="program-card__img" src="${w.image}" alt="${w.alt}" loading="lazy" width="600" height="450">
              <span class="badge badge--accent program-card__badge">${w.category}</span>
            </div>
            <div class="program-card__body">
              <h3 class="program-card__title">${w.name}</h3>
              <p class="program-card__desc">${w.description}</p>
              <div class="program-card__focus"><strong>Focus</strong>${w.focus}</div>
              <button type="button" class="btn btn--secondary btn--full" data-workout-id="${w.id}">
                Explore Program ${icon('arrowRight')}
              </button>
            </div>
          </article>
        `
        )
        .join('');

      grid.querySelectorAll('[data-workout-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = config.workouts.find((x) => x.id === btn.dataset.workoutId);
          if (!item || !modal) return;
          modalTitle.textContent = item.name;
          modalBody.innerHTML = `
            <img class="modal__hero-img" src="${item.image}" alt="${item.alt}">
            <div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-bottom:1rem;">
              <span class="badge badge--accent">${item.category}</span>
              <span class="badge">${item.focus}</span>
            </div>
            <p style="color:#D2D8D2;margin-bottom:1rem;">${item.details.overview}</p>
            <h4 style="font-family:var(--font-ui);font-size:0.78rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--color-accent);">Program Highlights</h4>
            <ul class="modal-list">
              ${item.details.highlights.map((h) => `<li>${icon('check')}<span>${h}</span></li>`).join('')}
            </ul>
            <p class="demo-banner" style="margin-top:1.35rem;">${item.details.note}</p>
            <div style="margin-top:1.35rem;display:flex;gap:0.75rem;flex-wrap:wrap;">
              <a href="#contact" class="btn btn--primary" data-modal-close-jump>Enquire About Program</a>
              <button type="button" class="btn btn--secondary" data-close-inner>Close</button>
            </div>
          `;
          modalBody.querySelector('[data-close-inner]')?.addEventListener('click', () => closeModal(modal));
          modalBody.querySelector('[data-modal-close-jump]')?.addEventListener('click', () => {
            closeModal(modal);
            const msg = document.getElementById('contact-message');
            if (msg) msg.value = `I would like to know more about the "${item.name}" (${item.category}) workout program.`;
          });
          openModal(modal);
        });
      });

      if (window.FITZONE_BIND_IMAGE_FALLBACKS) window.FITZONE_BIND_IMAGE_FALLBACKS(grid);
    };

    filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      filterBar.querySelectorAll('.filter-btn').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-pressed', 'true');
      renderCards(btn.dataset.filter || 'All');
    });

    renderCards('All');
  }

  function initNutritionFilters() {
    const config = window.FITZONE_CONFIG;
    const grid = document.getElementById('nutrition-grid');
    const filterBar = document.getElementById('nutrition-filters');
    const modal = document.getElementById('detail-modal');
    const modalTitle = document.getElementById('detail-modal-title');
    const modalBody = document.getElementById('detail-modal-body');

    if (!grid || !filterBar) return;

    const renderCards = (category) => {
      const items = config.nutrition.filter((item) => item.category === category);

      grid.innerHTML = items
        .map(
          (item, idx) => `
          <article class="nutrition-card is-filtering-in" style="animation-delay:${idx * 55}ms">
            <div class="nutrition-card__media">
              <img class="nutrition-card__img" src="${item.image}" alt="${item.alt}" loading="lazy" width="600" height="450" data-fallback-kind="nutrition" data-fallback-label="${item.category}">
              <span class="badge badge--outline-accent nutrition-card__cat">${item.category}</span>
            </div>
            <div class="nutrition-card__body">
              <h3 class="nutrition-card__title">${item.name}</h3>
              <p class="nutrition-card__desc">${item.description}</p>
              <div class="macro-grid" aria-label="Placeholder nutritional values">
                <div class="macro-cell"><span class="macro-cell__val">${item.calories}</span><span class="macro-cell__lbl">Calories</span></div>
                <div class="macro-cell"><span class="macro-cell__val">${item.protein}</span><span class="macro-cell__lbl">Protein</span></div>
                <div class="macro-cell"><span class="macro-cell__val">${item.carbs}</span><span class="macro-cell__lbl">Carbs</span></div>
                <div class="macro-cell"><span class="macro-cell__val">${item.fat}</span><span class="macro-cell__lbl">Fat</span></div>
              </div>
              <button type="button" class="btn btn--ghost btn--sm btn--full" data-food-id="${item.id}">
                View Meal Details
              </button>
            </div>
          </article>
        `
        )
        .join('');

      grid.querySelectorAll('[data-food-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = config.nutrition.find((x) => x.id === btn.dataset.foodId);
          if (!item || !modal) return;
          modalTitle.textContent = item.name;
          modalBody.innerHTML = `
            <img class="modal__hero-img" src="${item.image}" alt="${item.alt}" data-fallback-kind="nutrition" data-fallback-label="${item.category}">
            <span class="badge badge--accent" style="margin-bottom:0.85rem;">${item.category}</span>
            <p style="color:#D2D8D2;margin-bottom:1rem;">${item.description}</p>
            <div class="macro-grid" style="margin-bottom:1.25rem;">
              <div class="macro-cell"><span class="macro-cell__val">${item.calories}</span><span class="macro-cell__lbl">Calories</span></div>
              <div class="macro-cell"><span class="macro-cell__val">${item.protein}</span><span class="macro-cell__lbl">Protein</span></div>
              <div class="macro-cell"><span class="macro-cell__val">${item.carbs}</span><span class="macro-cell__lbl">Carbs</span></div>
              <div class="macro-cell"><span class="macro-cell__val">${item.fat}</span><span class="macro-cell__lbl">Fat</span></div>
            </div>
            <h4 style="font-family:var(--font-ui);font-size:0.78rem;letter-spacing:0.14em;text-transform:uppercase;color:var(--color-accent);">Typical Ingredients</h4>
            <ul class="modal-list">
              ${item.ingredients.map((ing) => `<li>${icon('check')}<span>${ing}</span></li>`).join('')}
            </ul>
            <p class="demo-banner" style="margin-top:1.25rem;">Nutritional values are placeholders until verified. Actual needs vary by individual goals and portion size.</p>
          `;
          if (window.FITZONE_BIND_IMAGE_FALLBACKS) window.FITZONE_BIND_IMAGE_FALLBACKS(modalBody);
          openModal(modal);
        });
      });

      if (window.FITZONE_BIND_IMAGE_FALLBACKS) window.FITZONE_BIND_IMAGE_FALLBACKS(grid);
    };

    filterBar.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      filterBar.querySelectorAll('.filter-btn').forEach((b) => {
        b.classList.remove('is-active');
        b.setAttribute('aria-pressed', 'false');
      });
      btn.classList.add('is-active');
      btn.setAttribute('aria-pressed', 'true');
      renderCards(btn.dataset.filter || 'Breakfast');
    });

    renderCards('Breakfast');
  }

  function initTestimonialsCarousel() {
    const config = window.FITZONE_CONFIG;
    const track = document.getElementById('testimonial-track');
    const dotsWrap = document.getElementById('testimonial-dots');
    const prevBtn = document.getElementById('testimonial-prev');
    const nextBtn = document.getElementById('testimonial-next');
    const shell = document.getElementById('testimonial-shell');

    if (!track || !dotsWrap || !config.testimonials.length) return;

    const total = config.testimonials.length;
    let index = 0;

    track.innerHTML = config.testimonials
      .map(
        (t) => `
        <div class="testimonial-slide">
          <article class="testimonial-card">
            <div class="testimonial-card__rating">${t.rating} • Demo Content</div>
            <blockquote class="testimonial-card__quote">“${t.quote}”</blockquote>
            <div class="testimonial-card__author">
              <div class="testimonial-avatar" aria-hidden="true">${t.initials}</div>
              <div>
                <div class="testimonial-card__name">${t.name}</div>
                <div class="testimonial-card__plan">${t.membership}</div>
              </div>
            </div>
          </article>
        </div>
      `
      )
      .join('');

    dotsWrap.innerHTML = config.testimonials
      .map(
        (_, i) => `<button type="button" class="carousel-dot ${i === 0 ? 'is-active' : ''}" aria-label="Show testimonial ${i + 1}" data-slide-to="${i}"></button>`
      )
      .join('');

    const goTo = (nextIndex) => {
      index = (nextIndex + total) % total;
      track.style.transform = `translateX(-${index * 100}%)`;
      dotsWrap.querySelectorAll('.carousel-dot').forEach((dot, i) => {
        dot.classList.toggle('is-active', i === index);
      });
    };

    prevBtn?.addEventListener('click', () => goTo(index - 1));
    nextBtn?.addEventListener('click', () => goTo(index + 1));
    dotsWrap.addEventListener('click', (e) => {
      const dot = e.target.closest('[data-slide-to]');
      if (dot) goTo(Number(dot.dataset.slideTo));
    });

    // Touch swipe support
    if (shell) {
      let startX = 0;
      shell.addEventListener('touchstart', (e) => {
        startX = e.changedTouches[0].clientX;
      }, { passive: true });
      shell.addEventListener('touchend', (e) => {
        const diff = e.changedTouches[0].clientX - startX;
        if (Math.abs(diff) > 45) {
          goTo(diff > 0 ? index - 1 : index + 1);
        }
      }, { passive: true });
    }
  }

  function initFaqAccordion() {
    const config = window.FITZONE_CONFIG;
    const container = document.getElementById('faq-list');
    if (!container) return;

    container.innerHTML = config.faqs
      .map(
        (faq, i) => `
        <div class="faq-item ${i === 0 ? 'is-open' : ''}">
          <h3>
            <button type="button" class="faq-trigger" aria-expanded="${i === 0 ? 'true' : 'false'}" aria-controls="faq-panel-${i}" id="faq-btn-${i}">
              <span>${faq.question}</span>
              <span class="faq-trigger__icon">${icon('plus')}</span>
            </button>
          </h3>
          <div class="faq-panel" id="faq-panel-${i}" role="region" aria-labelledby="faq-btn-${i}">
            <div class="faq-panel__inner">
              <div class="faq-panel__content">${faq.answer}</div>
            </div>
          </div>
        </div>
      `
      )
      .join('');

    container.addEventListener('click', (e) => {
      const trigger = e.target.closest('.faq-trigger');
      if (!trigger) return;
      const item = trigger.closest('.faq-item');
      const isOpen = item.classList.contains('is-open');

      container.querySelectorAll('.faq-item').forEach((other) => {
        other.classList.remove('is-open');
        other.querySelector('.faq-trigger')?.setAttribute('aria-expanded', 'false');
      });

      if (!isOpen) {
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  }

  window.FITZONE_MODALS = { openModal, closeModal, bindGlobalModals };
  window.FITZONE_INIT_INTERACTIVE = function () {
    bindGlobalModals();
    initWorkoutFilters();
    initNutritionFilters();
    initTestimonialsCarousel();
    initFaqAccordion();
  };
})();
