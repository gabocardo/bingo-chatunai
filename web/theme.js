(() => {
  const key = 'chatunai.theme';
  const colors = { classic: '#740d2b', agua: '#7e0004', vinho: '#141518' };
  const root = document.documentElement;
  function apply(theme) {
    if (!Object.hasOwn(colors, theme)) theme = 'agua';
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = colors[theme];
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* Private browsing */ }
  apply(saved);
  document.addEventListener('DOMContentLoaded', () => {
    const select = document.getElementById('theme');
    select.value = root.dataset.theme;
    select.addEventListener('change', () => {
      apply(select.value);
      try { localStorage.setItem(key, select.value); } catch { /* Session only */ }
    });
  });
})();
