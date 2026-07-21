import './base.css';

const CONFIGURATOR_KEYS = [
  'product', 'view', 'b', 'm', 's', 'h', 'hf', 'u', 'g', 'embed', 'parentOrigin',
];

const params = new URLSearchParams(location.search);
const path = location.pathname.replace(/\/{2,}/g, '/');
const isConfiguratorRoute = path.startsWith('/configurator/')
  || path === '/configurator'
  || CONFIGURATOR_KEYS.some((key) => params.has(key));

document.documentElement.dataset.surface = isConfiguratorRoute ? 'configurator' : 'site';

if (isConfiguratorRoute) {
  await import('./main.js');
} else {
  await import('./home.js');
}
