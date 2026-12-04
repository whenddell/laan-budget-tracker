/* Decorative, one-time Home animations; no API requests or private data. */
(() => {
  const home = document.getElementById('home-view');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (!home || reduced.matches || !('IntersectionObserver' in window)) return;
  const groups = [
    ['.hero-copy > *', 85],
    ['.hero-visual', 0],
    ['.features article', 90],
    ['.section-intro', 0],
    ['.detail-grid .detail-card', 120],
    ['.travel-section > *', 120],
    ['.home-cta', 0],
  ];
  const balance = home.querySelector('[data-count]');
  let counted = false;
  function countBalance() {
    if (!balance || counted) return;
    counted = true;
    const target = Number(balance.dataset.count);
    const format = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });
    const start = performance.now();
    function tick(now) {
      if (home.hidden || reduced.matches || document.hidden) {
        balance.textContent = format.format(target);
        return;
      }
      const t = Math.min(1, (now - start) / 850);
      balance.textContent = format.format(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
        if (entry.target.classList.contains('hero-visual')) countBalance();
      }
    },
    { threshold: 0.1 }
  );
  for (const [selector, stagger] of groups) {
    home.querySelectorAll(selector).forEach((el, i) => {
      el.classList.add('reveal');
      el.style.setProperty('--delay', `${i * stagger}ms`);
      observer.observe(el);
    });
  }
  home.classList.add('motion-ready');
  reduced.addEventListener('change', (e) => {
    if (e.matches) {
      observer.disconnect();
      home.classList.remove('motion-ready');
    }
  });
})();
