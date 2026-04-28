/* =====================================================
   theme.js — Dark / Light mode toggle
   ----------------------------------------------------
   - Reads the initial theme from <html data-theme="..."> (set by an
     inline <head> script so there is no flash).
   - Wires #themeToggle to flip the attribute and persist the choice
     in localStorage under the key 'jk-theme'.
   - Falls back to the OS preference if the user has not chosen.
   ===================================================== */

const STORAGE_KEY = 'jk-theme';

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  try { localStorage.setItem(STORAGE_KEY, theme); } catch (_) {}
}

export function initThemeToggle() {
  const btn = document.getElementById('themeToggle');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next);
  });

  // Track OS preference *only* while the user has not made an explicit
  // choice — once they click the toggle we stop following the system.
  const media = window.matchMedia('(prefers-color-scheme: light)');
  media.addEventListener?.('change', (e) => {
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (_) {}
    if (saved) return;
    applyTheme(e.matches ? 'light' : 'dark');
  });
}
