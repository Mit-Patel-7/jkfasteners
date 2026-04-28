/* =====================================================
   animations.js — GSAP + ScrollTrigger orchestration
   ----------------------------------------------------
   Centralises every page animation:
     · hero entrance
     · stat counters
     · about reveals
     · timeline progress
     · product card stagger
     · contact reveal
   ===================================================== */

const { gsap, ScrollTrigger } = window;
gsap.registerPlugin(ScrollTrigger);

/** One-shot setup, called after the loader finishes. */
export function initAnimations() {
  initHero();
  initStatCounters();
  initSectionReveals();
  initTimeline();
  initProductCards();
  initNavScrollState();

  // Recalculate after fonts swap, images load, etc.
  window.addEventListener('load', () => ScrollTrigger.refresh());
}

// -----------------------------------------------------
// Hero entrance — title lines slide up, subtitle fades,
// CTA buttons cascade.
// -----------------------------------------------------
function initHero() {
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  tl.from('.hero__eyebrow', { y: 24, opacity: 0, duration: 0.6 })
    .from('.hero__line',    { y: 80, opacity: 0, duration: 0.9, stagger: 0.08 }, '-=0.3')
    .from('.hero__subtitle',{ y: 24, opacity: 0, duration: 0.7 }, '-=0.5')
    .from('.hero__actions .btn', { y: 20, opacity: 0, duration: 0.6, stagger: 0.1 }, '-=0.4')
    .from('.hero__stat',    { y: 30, opacity: 0, duration: 0.6, stagger: 0.1 }, '-=0.3')
    .from('.hero__hint',    { opacity: 0, duration: 0.6 }, '-=0.3')
    .from('.nav',           { y: -20, opacity: 0, duration: 0.6 }, '-=0.7');
}

// -----------------------------------------------------
// Animated number counters in the hero stats.
// -----------------------------------------------------
function initStatCounters() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = parseFloat(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    const obj = { v: 0 };
    gsap.to(obj, {
      v: target,
      duration: 2.0,
      ease: 'power2.out',
      delay: 0.8,
      onUpdate: () => { el.textContent = Math.round(obj.v) + suffix; },
    });
  });
}

// -----------------------------------------------------
// Generic section reveals — triggered as user scrolls.
// -----------------------------------------------------
function initSectionReveals() {
  // Section headings
  gsap.utils.toArray('.section-head').forEach((head) => {
    gsap.from(head.children, {
      y: 30,
      opacity: 0,
      duration: 0.8,
      stagger: 0.12,
      ease: 'power3.out',
      scrollTrigger: { trigger: head, start: 'top 80%' },
    });
  });

  // Reveal-text paragraphs in About
  gsap.utils.toArray('.reveal-text').forEach((el) => {
    gsap.to(el, {
      y: 0, opacity: 1,
      duration: 0.9,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 85%' },
    });
  });

  // Reveal-card features
  gsap.utils.toArray('.reveal-card').forEach((el, i) => {
    gsap.to(el, {
      y: 0, opacity: 1,
      duration: 0.7,
      delay: (i % 2) * 0.08,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%' },
    });
  });

  // Contact rows
  gsap.utils.toArray('.contact__row').forEach((el, i) => {
    gsap.from(el, {
      x: -30, opacity: 0,
      duration: 0.7,
      delay: i * 0.08,
      ease: 'power3.out',
      scrollTrigger: { trigger: '#contact', start: 'top 75%' },
    });
  });

  gsap.from('.contact__map', {
    x: 40, opacity: 0,
    duration: 0.9,
    ease: 'power3.out',
    scrollTrigger: { trigger: '#contact', start: 'top 75%' },
  });
}

// -----------------------------------------------------
// Timeline — progress bar + active state per item.
// -----------------------------------------------------
function initTimeline() {
  const items = gsap.utils.toArray('.timeline__item');
  const progress = document.getElementById('timelineProgress');
  const rail = document.querySelector('.timeline__rail');
  if (!rail || !progress) return;

  // Animate progress fill as user scrolls through the rail
  ScrollTrigger.create({
    trigger: rail,
    start: 'top 65%',
    end: 'bottom 70%',
    onUpdate: (self) => {
      progress.style.height = (self.progress * 100) + '%';
    },
  });

  // Activate each item as it enters
  items.forEach((item) => {
    ScrollTrigger.create({
      trigger: item,
      start: 'top 70%',
      end:   'bottom 50%',
      onEnter: () => item.classList.add('is-active'),
      onEnterBack: () => item.classList.add('is-active'),
    });
    // Card slide-in
    gsap.from(item.querySelector('.timeline__card'), {
      x: 40, opacity: 0,
      duration: 0.8,
      ease: 'power3.out',
      scrollTrigger: { trigger: item, start: 'top 80%' },
    });
  });
}

// -----------------------------------------------------
// Product cards — staggered fade-up + hover spotlight.
// -----------------------------------------------------
function initProductCards() {
  gsap.utils.toArray('.product-card').forEach((card, i) => {
    gsap.from(card, {
      y: 40, opacity: 0,
      duration: 0.7,
      delay: (i % 4) * 0.06,
      ease: 'power3.out',
      scrollTrigger: { trigger: card, start: 'top 88%' },
    });

    // Spotlight follow
    card.addEventListener('mousemove', (e) => {
      const rect = card.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width)  * 100;
      const my = ((e.clientY - rect.top)  / rect.height) * 100;
      card.style.setProperty('--mx', mx + '%');
      card.style.setProperty('--my', my + '%');
    });
  });
}

// -----------------------------------------------------
// Nav: collapsed/expanded class as user scrolls + active link highlight.
// -----------------------------------------------------
function initNavScrollState() {
  const nav = document.getElementById('nav');
  if (!nav) return;

  ScrollTrigger.create({
    start: 100,
    onUpdate: (self) => {
      nav.classList.toggle('is-scrolled', self.scroll() > 50);
    },
  });

  // Highlight active link based on which section is in view
  const links = document.querySelectorAll('.nav__link');
  const map = new Map();
  links.forEach((l) => {
    const id = l.dataset.target;
    if (id) map.set(id, l);
  });

  document.querySelectorAll('section.section').forEach((sec) => {
    ScrollTrigger.create({
      trigger: sec,
      start: 'top 50%',
      end:   'bottom 50%',
      onToggle: (self) => {
        if (self.isActive) {
          links.forEach(l => l.classList.remove('is-active'));
          map.get(sec.id)?.classList.add('is-active');
        }
      },
    });
  });
}

// -----------------------------------------------------
// Modal open/close transitions — used by main.js
// -----------------------------------------------------
export function openModal(modal) {
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  // Inner content stagger
  gsap.fromTo(
    modal.querySelectorAll('.modal__category, .modal__title, .modal__desc, .modal__specs, .modal__cta'),
    { y: 18, opacity: 0 },
    { y: 0, opacity: 1, duration: 0.55, stagger: 0.07, ease: 'power3.out', delay: 0.18 }
  );
}

export function closeModal(modal) {
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}
