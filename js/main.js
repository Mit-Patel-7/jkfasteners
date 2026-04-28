/* =====================================================
   main.js — App entry point
   ----------------------------------------------------
   Wires together loader, scenes and animations:
     1. Boot the loading screen.
     2. Build the hero & about 3D scenes.
     3. Render product cards (each with its own canvas).
     4. Initialise GSAP animations once loaded.
     5. Wire navigation, modal, and smooth-scroll handlers.
   ===================================================== */

import {
  PRODUCTS,
  createHeroScene,
  createAboutScene,
  createCardScene,
  createModalScene,
} from './scene.js';

import { createLoaderManager } from './loader.js';
import { initAnimations, openModal, closeModal } from './animations.js';
import { initThemeToggle } from './theme.js';

initThemeToggle();

// -----------------------------------------------------
// 1. Boot — loader runs immediately, finishes once
//    every scene has rendered its first frame.
// -----------------------------------------------------
const { complete: completeLoader } = createLoaderManager();

// -----------------------------------------------------
// 2. Hero scene
// -----------------------------------------------------
const heroCanvas = document.getElementById('heroCanvas');
const hero = createHeroScene(heroCanvas);

// About scene (subtle background)
const aboutCanvas = document.getElementById('aboutCanvas');
const about = createAboutScene(aboutCanvas);

// -----------------------------------------------------
// 3. Product cards — render grid + per-card 3D scene
// -----------------------------------------------------
const grid = document.getElementById('productsGrid');
const cardScenes = [];

PRODUCTS.forEach((product) => {
  const card = document.createElement('article');
  card.className = 'product-card';
  card.dataset.productId = product.id;

  card.innerHTML = `
    <div class="product-card__canvas-wrap">
      <span class="product-card__badge">${product.category}</span>
      <canvas class="product-card__canvas" aria-label="${product.title} 3D preview"></canvas>
      <span class="product-card__view" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M5 12h14M13 5l7 7-7 7"/>
        </svg>
      </span>
    </div>
    <div class="product-card__body">
      <h3 class="product-card__title">${product.title}</h3>
      <p class="product-card__sub">${product.sub}</p>
    </div>
  `;
  grid.appendChild(card);

  // Lazy-create the 3D thumbnail when the card scrolls near the viewport.
  const canvas = card.querySelector('.product-card__canvas');
  let scene = null;
  const lazyObs = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !scene) {
      scene = createCardScene(canvas, product.id);
      cardScenes.push(scene);
      lazyObs.disconnect();
    }
  }, { rootMargin: '200px' });
  lazyObs.observe(card);

  // Click → open modal
  card.addEventListener('click', () => openProductModal(product));
});

// -----------------------------------------------------
// 4. Modal — single shared OrbitControls viewer
// -----------------------------------------------------
const modal = document.getElementById('productModal');
const modalCanvas = document.getElementById('modalCanvas');
const modalScene = createModalScene(modalCanvas);
// The modal is hidden on load — pause its render loop until it actually opens.
modalScene.pause();

const $modalCategory = document.getElementById('modalCategory');
const $modalTitle    = document.getElementById('modalTitle');
const $modalDesc     = document.getElementById('modalDesc');
const $modalSpecs    = document.getElementById('modalSpecs');

function openProductModal(product) {
  $modalCategory.textContent = product.category;
  $modalTitle.textContent    = product.title;
  $modalDesc.textContent     = product.desc;

  $modalSpecs.innerHTML = product.specs
    .map(([k, v]) => `
      <div class="spec">
        <div class="spec__label">${k}</div>
        <div class="spec__value">${v}</div>
      </div>
    `).join('');

  modalScene.setProduct(product.id);
  modalScene.resume();
  openModal(modal);
}

function closeProductModal() {
  closeModal(modal);
  // Pause modal rendering while hidden to save GPU
  setTimeout(() => modalScene.pause(), 350);
}

modal.querySelectorAll('[data-modal-close]').forEach(el => {
  el.addEventListener('click', closeProductModal);
});

// ESC closes modal
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal.classList.contains('is-open')) {
    closeProductModal();
  }
});

// Auto-rotate toggle
document.getElementById('modalAutoRotate').addEventListener('click', () => {
  modalScene.controls.autoRotate = !modalScene.controls.autoRotate;
});

// Reset view
document.getElementById('modalReset').addEventListener('click', () => {
  modalScene.controls.reset();
});

// -----------------------------------------------------
// 5. Navigation — smooth scroll + mobile menu
// -----------------------------------------------------
document.querySelectorAll('[data-scroll-to], .nav__link').forEach((el) => {
  el.addEventListener('click', (e) => {
    const targetId = el.dataset.scrollTo || el.dataset.target || el.getAttribute('href')?.slice(1);
    if (!targetId) return;
    const target = document.getElementById(targetId);
    if (!target) return;
    e.preventDefault();
    window.scrollTo({
      top: target.getBoundingClientRect().top + window.scrollY - 60,
      behavior: 'smooth',
    });
    document.getElementById('navLinks').classList.remove('is-open');
  });
});

const $menu = document.getElementById('navMenu');
const $links = document.getElementById('navLinks');
$menu?.addEventListener('click', () => $links.classList.toggle('is-open'));

document.getElementById("currentYear").textContent = "Copyright © " + new Date().getFullYear();

// -----------------------------------------------------
// 5b. Contact form — submits to FormSubmit.co via AJAX
//     so the page never reloads; toasts give the user feedback.
// -----------------------------------------------------
const contactForm = document.getElementById('contactForm');
if (contactForm) {
  const FORMSUBMIT_ENDPOINT = 'https://formsubmit.co/ajax/jkforging01@gmail.com';
  const submitBtn = contactForm.querySelector('.contact__form-submit');

  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Native HTML5 validation — if invalid, show built-in messages.
    if (!contactForm.checkValidity()) {
      contactForm.reportValidity();
      return;
    }

    // Block submission if the honeypot was filled (likely a bot).
    if (contactForm.elements['_honey']?.value) return;

    submitBtn.disabled = true;
    submitBtn.classList.add('is-loading');

    try {
      const res = await fetch(FORMSUBMIT_ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(contactForm),
      });
      const data = await res.json().catch(() => ({}));

      // FormSubmit returns success: "true" (string) on success.
      const ok = res.ok && (data.success === 'true' || data.success === true);
      if (ok) {
        showToast("Message sent — we'll be in touch within one business day.", 'success');
        contactForm.reset();
      } else {
        showToast(data.message || 'Could not send. Please email jkforging01@gmail.com directly.', 'error');
      }
    } catch (err) {
      console.error('Contact form error:', err);
      showToast('Connection failed. Please email jkforging01@gmail.com directly.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.classList.remove('is-loading');
    }
  });
}

/**
 * Lightweight toast notification.
 * Creates a single shared container on first use, then appends
 * dismissable toasts that auto-fade after 4.5s.
 */
function showToast(message, type = 'success') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <span class="toast__dot" aria-hidden="true"></span>
    <span class="toast__msg"></span>
  `;
  toast.querySelector('.toast__msg').textContent = message;
  container.appendChild(toast);

  // Trigger CSS transition on next frame
  requestAnimationFrame(() => toast.classList.add('is-visible'));

  // Auto-dismiss
  setTimeout(() => {
    toast.classList.remove('is-visible');
    setTimeout(() => toast.remove(), 450);
  }, 4500);
}

// -----------------------------------------------------
// 6. Mark loader complete + start animations
// -----------------------------------------------------
// We use procedural geometry — no real assets to wait on,
// so signal the loader to finish once the first frame
// of the hero scene has rendered.
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    completeLoader();
  });
});

document.addEventListener('app:loaded', () => {
  initAnimations();
}, { once: true });

// -----------------------------------------------------
// 7. Cleanup on unload (good practice for Three.js)
// -----------------------------------------------------
window.addEventListener('beforeunload', () => {
  hero.dispose();
  about.dispose();
  modalScene.dispose();
  cardScenes.forEach(s => s.dispose());
});
