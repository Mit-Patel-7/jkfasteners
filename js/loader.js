/* =====================================================
   loader.js — Loading screen + asset preloader
   ----------------------------------------------------
   Three.js LoadingManager with a smooth fake progress
   ramp so the loader never feels jarring even when
   assets resolve instantly (we're using procedural
   geometry, so real loads are minimal).
   ===================================================== */

import * as THREE from 'three';

const STATUSES = [
  'Heating the forge…',
  'Aligning threads…',
  'Polishing fasteners…',
  'Calibrating tolerances…',
  'Final inspection…',
];

export function createLoaderManager() {
  const manager = new THREE.LoadingManager();

  const $bar     = document.getElementById('loaderBarFill');
  const $percent = document.getElementById('loaderPercent');
  const $status  = document.getElementById('loaderStatus');
  const $loader  = document.getElementById('loader');

  let displayed = 0;     // smoothly-eased percent shown to user
  let target    = 0;     // actual progress target
  let raf       = 0;

  manager.onStart   = () => { target = 5; };
  manager.onProgress = (_url, loaded, total) => {
    target = Math.max(target, (loaded / total) * 95);
  };
  manager.onLoad    = () => { target = 100; };
  manager.onError   = (url) => console.warn('Asset failed to load:', url);

  // Smooth ramp loop — runs even before any real asset starts
  function tick() {
    raf = requestAnimationFrame(tick);
    // If no real assets queued, slowly drift up so user sees motion
    if (target < 90) target += 0.4;
    displayed += (target - displayed) * 0.08;

    const pct = Math.min(100, Math.round(displayed));
    if ($bar)     $bar.style.width = pct + '%';
    if ($percent) $percent.textContent = pct + '%';
    if ($status)  $status.textContent = STATUSES[Math.min(STATUSES.length - 1, Math.floor(pct / 22))];

    if (pct >= 100) {
      cancelAnimationFrame(raf);
      finish();
    }
  }

  function finish() {
    if (!$loader) return;
    // Small grace pause then fade out
    setTimeout(() => {
      $loader.classList.add('is-hidden');
      document.dispatchEvent(new CustomEvent('app:loaded'));
    }, 350);
  }

  /** Force the loader to complete (e.g. when there are no assets). */
  function complete() {
    target = 100;
  }

  // Begin the ramp immediately
  tick();

  return { manager, complete };
}
