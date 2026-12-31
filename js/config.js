/* Load public content from the backend before starting the site. */
(function () {
  'use strict';
  const scripts = [
    '/js/icons.js', '/services/enquiry-service.js', '/js/navigation.js',
    '/js/filters.js', '/js/gallery.js', '/js/contact.js', '/js/main.js'
  ];
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  function hydrate(content) {
    const settings = content.pageSettings;
    document.title = settings.title;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = settings.description;
    const lead = document.querySelector('[data-hero-lead]');
    if (lead) lead.textContent = settings.heroTitleLead;
    document.querySelectorAll('[data-indicator]').forEach(el => {
      const lines = settings.indicators[Number(el.dataset.indicator)] || [];
      el.replaceChildren(...lines.flatMap((line, i) => i ? [document.createElement('br'), document.createTextNode(line)] : [document.createTextNode(line)]));
    });
    document.querySelectorAll('.brand-logo__name').forEach(el => {
      const accent = document.createElement('span');
      accent.textContent = settings.brandParts[1] || '';
      el.replaceChildren(document.createTextNode(settings.brandParts[0] || ''), accent);
    });
    const notice = document.querySelector('[data-footer-notice]');
    if (notice) notice.textContent = settings.footerNotice;
    for (const [id, items, allLabel] of [
      ['workout-filters', content.workouts, settings.allLevelsLabel],
      ['nutrition-filters', content.nutrition, null],
      ['gallery-filters', content.gallery, settings.allLabel]
    ]) {
      const bar = document.getElementById(id);
      if (!bar) continue;
      const categories = [...new Set(items.map(item => item.category))];
      const values = allLabel ? ['All', ...categories] : categories;
      bar.replaceChildren(...values.map((value, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'filter-btn' + (index === 0 ? ' is-active' : '');
        button.dataset.filter = value;
        button.setAttribute('aria-pressed', String(index === 0));
        button.textContent = value === 'All' ? allLabel : settings.categoryLabels[value] || value;
        return button;
      }));
    }
    document.querySelectorAll('[data-site-copy]').forEach(el => {
      const copy = content.copy[el.dataset.siteCopy];
      if (!copy) return;
      if ('text' in copy) el.textContent = copy.text;
      else {
        const accent = document.createElement('span');
        accent.className = 'accent';
        accent.textContent = copy.accent || '';
        el.replaceChildren(document.createTextNode((copy.lead || '') + ' '), accent,
          document.createTextNode(copy.tail ? ' ' + copy.tail : ''));
      }
    });
    document.querySelectorAll('[data-site-media]').forEach(el => {
      const source = content.pageMedia[el.dataset.siteMedia];
      if (source) el.src = source;
    });
    const hero = document.querySelector('[data-site-media="image1"]');
    const og = document.querySelector('meta[property="og:image"]');
    if (hero && og) og.content = hero.src;
    document.querySelectorAll('[data-plan-id]').forEach(el => {
      const plan = content.memberships.find(item => item.id === el.dataset.planId);
      if (plan) el.dataset.plan = plan.name;
    });
    for (const id of ['contact-plan', 'reg-plan']) {
      const select = document.getElementById(id);
      if (!select) continue;
      const options = [new Option('Select a plan', '')];
      for (const plan of content.memberships) {
        options.push(new Option(plan.name + ' (' + plan.duration + ' — ' + plan.price + ')', plan.name));
      }
      if (id === 'contact-plan') options.push(new Option(settings.enquiryExtraPlan, settings.enquiryExtraPlan));
      select.replaceChildren(...options);
      if (id === 'reg-plan') select.value = content.memberships.find(p => p.featured)?.name || '';
    }
    document.querySelectorAll('select[name="fitnessGoal"]').forEach(select => {
      select.replaceChildren(...settings.fitnessGoals.map(goal => new Option(goal, goal)));
    });
  }
  async function start() {
    try {
      const response = await fetch('/api/site-content', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) throw new Error('Content unavailable');
      const content = await response.json();
      window.FITZONE_CONFIG = content;
      hydrate(content);
      for (const script of scripts) await loadScript(script);
      document.documentElement.classList.remove('site-loading');
    } catch {
      const status = document.createElement('div');
      status.id = 'site-load-status';
      status.setAttribute('role', 'alert');
      status.textContent = 'Website content is temporarily unavailable. Please refresh to try again.';
      document.body.appendChild(status);
    }
  }
  start();
})();
