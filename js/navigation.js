/* ==========================================================================
   FITZONE — Header, Active Nav Spy & Accessible Mobile Drawer
   ========================================================================== */

(function () {
  'use strict';

  function initNavigation() {
    const header = document.getElementById('site-header');
    const toggleBtn = document.getElementById('menu-toggle');
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('mobile-nav-backdrop');
    const closeBtn = document.getElementById('drawer-close');
    const drawerLinks = drawer ? drawer.querySelectorAll('a, [data-open-registration]') : [];
    const navLinks = document.querySelectorAll('.nav-link, .mobile-nav-link');
    const sections = document.querySelectorAll('main section[id]');

    // Sticky header background transition
    const updateHeader = () => {
      if (!header) return;
      header.classList.toggle('is-scrolled', window.scrollY > 36);
    };
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });

    // Mobile drawer controls
    let lastFocused = null;
    const setDrawerOpen = (open) => {
      if (!drawer || !toggleBtn || !backdrop) return;
      toggleBtn.setAttribute('aria-expanded', String(open));
      drawer.classList.toggle('is-open', open);
      backdrop.classList.toggle('is-open', open);
      drawer.setAttribute('aria-hidden', String(!open));
      drawer.inert = !open;
      document.body.classList.toggle('no-scroll', open);

      if (open) {
        lastFocused = document.activeElement;
        if (closeBtn) closeBtn.focus();
      } else if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
        lastFocused = null;
      }
    };

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        const isOpen = toggleBtn.getAttribute('aria-expanded') === 'true';
        setDrawerOpen(!isOpen);
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', () => setDrawerOpen(false));
    if (backdrop) backdrop.addEventListener('click', () => setDrawerOpen(false));

    drawerLinks.forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer && drawer.classList.contains('is-open')) {
        setDrawerOpen(false);
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && drawer?.classList.contains('is-open')) setDrawerOpen(false);
    });

    // Active section highlight using Intersection Observer
    if ('IntersectionObserver' in window && sections.length) {
      const setActive = (id) => {
        navLinks.forEach((link) => {
          const href = link.getAttribute('href') || '';
          link.classList.toggle('is-active', href === `#${id}`);
        });
      };

      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((entry) => entry.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
          if (visible.length > 0) {
            setActive(visible[0].target.id);
          }
        },
        { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35, 0.6] }
      );

      sections.forEach((sec) => observer.observe(sec));
    }
  }

  window.FITZONE_INIT_NAV = initNavigation;
})();
