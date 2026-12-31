/* ==========================================================================
   LEE Gym — Gallery Filter, Full-Screen Lightbox & Video Modal
   ========================================================================== */

(function () {
  'use strict';

  function initGallery() {
    const config = window.FITZONE_CONFIG;
    const grid = document.getElementById('gallery-grid');
    const filterBar = document.getElementById('gallery-filters');
    const videoGrid = document.getElementById('video-grid');
    const lightbox = document.getElementById('lightbox-modal');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxTitle = document.getElementById('lightbox-title');
    const lightboxCat = document.getElementById('lightbox-cat');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    const videoModal = document.getElementById('video-modal');
    const videoTitle = document.getElementById('video-modal-title');
    const videoBody = document.getElementById('video-modal-body');

    if (!grid || !filterBar) return;

    let currentItems = [...config.gallery];
    let currentIndex = 0;

    const showLightboxAt = (idx) => {
      if (!currentItems.length || !lightbox) return;
      currentIndex = (idx + currentItems.length) % currentItems.length;
      const item = currentItems[currentIndex];
      lightboxImg.src = item.image;
      lightboxImg.alt = item.alt;
      lightboxTitle.textContent = item.title;
      lightboxCat.textContent = `${item.category} • ${currentIndex + 1} / ${currentItems.length}`;
      window.FITZONE_MODALS.openModal(lightbox);
    };

    const renderGallery = (category) => {
      currentItems =
        category === 'All'
          ? [...config.gallery]
          : config.gallery.filter((g) => g.category === category);

      grid.innerHTML = currentItems
        .map(
          (item, i) => `
          <button type="button" class="gallery-item ${category === 'All' && item.wide ? 'gallery-item--wide' : ''} is-filtering-in" data-gal-idx="${i}" aria-label="Open image: ${item.title}" style="animation-delay:${i * 35}ms">
            <img class="gallery-item__img" src="${item.image}" alt="${item.alt}" loading="lazy" width="600" height="450">
            <div class="gallery-item__meta">
              <span class="gallery-item__cat">${item.category}</span>
              <span class="gallery-item__title">${item.title}</span>
            </div>
          </button>
        `
        )
        .join('');

      grid.querySelectorAll('[data-gal-idx]').forEach((btn) => {
        btn.addEventListener('click', () => showLightboxAt(Number(btn.dataset.galIdx)));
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
      renderGallery(btn.dataset.filter || 'All');
    });

    prevBtn?.addEventListener('click', () => showLightboxAt(currentIndex - 1));
    nextBtn?.addEventListener('click', () => showLightboxAt(currentIndex + 1));

    document.addEventListener('keydown', (e) => {
      if (!lightbox || !lightbox.classList.contains('is-open')) return;
      if (e.key === 'ArrowLeft') showLightboxAt(currentIndex - 1);
      if (e.key === 'ArrowRight') showLightboxAt(currentIndex + 1);
    });

    // Touch swipe in lightbox
    if (lightbox) {
      let startX = 0;
      lightbox.addEventListener('touchstart', (e) => {
        startX = e.changedTouches[0].clientX;
      }, { passive: true });
      lightbox.addEventListener('touchend', (e) => {
        const diff = e.changedTouches[0].clientX - startX;
        if (Math.abs(diff) > 50) showLightboxAt(diff > 0 ? currentIndex - 1 : currentIndex + 1);
      }, { passive: true });
    }

    // Video Gallery
    if (videoGrid && config.videos) {
      videoGrid.innerHTML = config.videos
        .map(
          (vid) => `
          <button type="button" class="video-card" data-vid-id="${vid.id}" aria-label="Play video: ${vid.title}">
            <img class="video-card__img" src="${vid.thumbnail}" alt="${vid.title}" loading="lazy" width="640" height="360">
            <span class="video-card__play" aria-hidden="true">${window.FITZONE_ICON('play')}</span>
            <span class="video-card__caption">
              <span class="video-card__label">${vid.category}</span>
              <span class="video-card__name" style="display:block;">${vid.title}</span>
            </span>
          </button>
        `
        )
        .join('');

      videoGrid.querySelectorAll('[data-vid-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const vid = config.videos.find((v) => v.id === btn.dataset.vidId);
          if (!vid || !videoModal) return;
          videoTitle.textContent = vid.title;

          if (vid.videoUrl) {
            videoBody.innerHTML = `
              <div class="video-player-box">
                <video controls playsinline preload="metadata" poster="${vid.thumbnail}">
                  <source src="${vid.videoUrl}" type="video/mp4">
                  Your browser does not support HTML5 video playback.
                </video>
              </div>
            `;
          } else {
            videoBody.innerHTML = `
              <div class="video-player-box">
                <img src="${vid.thumbnail}" alt="${vid.title}" style="width:100%;aspect-ratio:16/9;object-fit:cover;opacity:0.45;">
              </div>
              <p class="demo-banner" style="margin-top:1.25rem;width:100%;">
                No video file is configured yet for this slot. ${vid.note}
              </p>
            `;
          }
          window.FITZONE_MODALS.openModal(videoModal);
        });
      });
    }

    renderGallery('All');
  }

  window.FITZONE_INIT_GALLERY = initGallery;
})();
