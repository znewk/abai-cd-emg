import { signal } from '@preact/signals';

const parse = () => {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [path, q] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(q || ''));
  return { parts, query, path: '/' + parts.join('/') };
};

export const route = signal(parse());
window.addEventListener('hashchange', () => {
  route.value = parse();
  const m = document.querySelector('.main');
  if (m) m.scrollTop = 0;
});

export function go(path) {
  const h = '#' + path;
  if (location.hash === h) route.value = parse(); else location.hash = h;
}
export const href = (path) => '#' + path;
