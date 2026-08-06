(function () {
  const loadedScripts = new Map();

  function loadScriptOnce(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const promise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) return resolve();
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(script);
    });
    loadedScripts.set(src, promise);
    return promise;
  }

  async function loadPdfJs() {
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
    if (window.pdfjsLib) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
  }

  async function loadChartJs() {
    await loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js');
  }

  async function apiFetch(path, options = {}) {
    const configured = window.CAMPUSPREP_CONFIG?.API_BASE_URL;
    if (!configured) {
      console.error('CAMPUSPREP_CONFIG missing — check that config.js is loaded before this script.');
    }
    // Strip a trailing slash so `${base}${path}` never produces a double
    // slash (e.g. base 'https://x.com/' + path '/api/y' -> '//api/y'),
    // which silently fails to match the backend's Vercel route pattern.
    const base = (configured || 'https://campus-prep-backend.onrender.com').replace(/\/$/, '');
    const res = await fetch(`${base}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || body.code || `Request failed: ${res.status}`);
    }
    return res;
  }

  function rafThrottle(fn) {
    let frame = null;
    let lastArgs = null;
    return function throttled(...args) {
      lastArgs = args;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        fn(...lastArgs);
      });
    };
  }

  window.CampusPrep = { apiFetch, loadChartJs, loadPdfJs, rafThrottle };
})();
