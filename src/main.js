import './styles.css';

const COLLECTION_REGISTRY_URL = '/collections/index.json';
const DEFAULT_COLLECTION_URL = '/collections/collection_01/manifest.json';
const LEGACY_CONFIG_URL = '/config/config.json';
const LEGACY_PRODUCT_ID = 'AUR-SID-01';
const GROUP_ORDER = ['BODY', 'METAL', 'STONE', 'HANDLE', 'UPHOLSTERY', 'GLASS'];
const URL_KEYS = { BODY: 'b', METAL: 'm', STONE: 's', HANDLE_GEOMETRY: 'h', HANDLE_FINISH: 'hf', UPHOLSTERY: 'u', GLASS: 'g' };
const DEFAULT_KEYS = { BODY: 'body', METAL: 'metal', STONE: 'stone', UPHOLSTERY: 'upholstery', GLASS: 'glass' };
const GROUP_LABELS = { BODY: 'Корпус', METAL: 'Металл', STONE: 'Камень', HANDLE: 'Ручки', UPHOLSTERY: 'Обивка', GLASS: 'Стекло' };
const STATUS_LABELS = {
  EXTERNAL_LAYER_DEMO_READY: 'Демо готово', LAYER_DEMO_READY: 'Демо готово', LAYER_DEMO_PARTIAL: 'Частичное демо', SOURCE_REQUIRED: 'Нужен источник',
  READY: 'Доступно', FIXED: 'Фиксировано', N_A: 'Не применяется', PENDING_SOURCE_RENDER: 'Нужен рендер', PENDING_MASK_REVIEW: 'Проверка маски',
};
const SWATCHES = {
  B01:'#4a2d20', B02:'#9b7953', B03:'#e7e4dc', B04:'#66694b', B05:'#171715',
  M01:'#a9adb0', M02:'#e3e4e2', M03:'#93989a', M04:'#aa8150', M05:'#d4ab69', M06:'#765235', M07:'#a96543', M08:'#d4875e', M09:'#654030',
  S01:'#dedad1', S02:'#252421', H0:'#20201d', HR:'#a47a47', HB:'#8d6840', HF00:'#20201d', HF01:'#a9adb0', HF02:'#e3e4e2',
  HF03:'#93989a', HF04:'#aa8150', HF05:'#d4ab69', HF06:'#765235', HF07:'#a96543', HF08:'#d4875e', HF09:'#654030',
  U01:'#c2b19d', U02:'#70665b', U03:'#3b3935', G01:'#758185', G02:'#2d3335',
};

const app = document.querySelector('#app');
let collectionRecord = null;
let collection;
let collectionUrl;
let legacyConfig = null;
let activeProduct;
let activeProductId;
let selection = {};
let lastHandleFinish = 'HF06';
let viewMode = new URLSearchParams(location.search).get('view') === 'interior' ? 'interior' : 'product';
let rendererContext = null;
let renderVersion = 0;
let productLoadVersion = 0;
let compareSnapshot = null;
let showingComparison = false;
const rememberedSelections = new Map();

try {
  const registry = await fetchJson(new URL(COLLECTION_REGISTRY_URL, location.href));
  const routeSlug = location.pathname.match(/^\/configurator\/([^/]+)/)?.[1];
  const requestedCollection = registry.collections?.find(item => item.slug === routeSlug && item.manifest);
  collectionRecord = requestedCollection
    || registry.collections?.find(item => item.slug === registry.defaultCollection)
    || registry.collections?.[0]
    || null;
} catch { /* the collection manifest remains the source of truth */ }

const COLLECTION_URL = collectionRecord?.manifest || DEFAULT_COLLECTION_URL;

try {
  ({ collection, collectionUrl, legacyConfig } = await loadCatalog());
} catch (error) {
  app.innerHTML = '<div class="fatal"><b>!</b><h1>Каталог не загрузился</h1><p>Не удалось получить manifest коллекции и резервную конфигурацию.</p><button onclick="location.reload()">Повторить</button></div>';
  throw error;
}

const products = orderedProducts(collection);
const collectionNumber = collectionRecord?.number || String(collection.collectionId || '').match(/(\d+)$/)?.[1]?.padStart(2, '0') || '01';
const collectionShortName = collectionRecord?.name || 'BRUNE';
const collectionDisplayName = collectionRecord ? `${collectionRecord.name} ${collectionRecord.number} · ${collectionRecord.subtitle}` : (collection.collectionName || 'AURBRUNE · Collection 01');
const requestedProduct = new URLSearchParams(location.search).get('product');
const requestedEntry = products.find(product => [product.productId, product.familyId, product.revisionId].includes(requestedProduct));
const legacyEntry = products.find(product => product.familyId === LEGACY_PRODUCT_ID || product.productId === LEGACY_PRODUCT_ID);
activeProductId = requestedEntry?.productId || legacyEntry?.productId || products[0]?.productId;
activeProduct = getProduct(activeProductId);
selection = defaultsFor(activeProduct);
applyUrlOptions();

app.innerHTML = `
  <a class="skip-link" href="#configurator-main">Перейти к конфигуратору</a>
  <div class="shell" data-embed="${new URLSearchParams(location.search).get('embed') === '1'}">
    <header class="header">
      <a class="brand" href="/" aria-label="AURBRUNE — вернуться на главную"><b>A</b><span><strong>AURBRUNE</strong><small>${escapeHtml(collectionShortName)} ${escapeHtml(collectionNumber)} · CONFIGURATION ATELIER</small></span></a>
      <button class="catalog-open" data-open-catalog type="button"><span>Выбранная модель</span><b id="catalog-current"></b><em>${products.length} изделий</em></button>
      <div class="header__meta"><a href="/">На сайт</a><i></i><span>PHOTOREAL CONFIGURATOR</span><i></i><span>${escapeHtml(collectionShortName)} ${escapeHtml(collectionNumber)}</span></div>
    </header>

    <nav class="product-picker" aria-label="Модели коллекции">
      <div class="product-picker__head">
        <div><span>${escapeHtml(collectionShortName)} ${escapeHtml(collectionNumber)}</span><strong>Выберите предмет</strong></div>
        <button type="button" data-open-catalog>Все модели <em>${products.length}</em></button>
      </div>
      <div class="product-rail" id="product-rail"></div>
    </nav>

    <main class="workspace" id="configurator-main">
      <section class="viewer" id="configurator-viewer" aria-label="Фотореалистичный предпросмотр изделия">
        <div class="viewer__head">
          <div><span id="product-category"></span><strong id="product-id"></strong></div>
          <div class="view-toggle" aria-label="Ракурс">
            <button type="button" data-view="product" aria-pressed="true">Предмет</button>
            <button type="button" data-view="interior" aria-pressed="false" disabled>В интерьере <small>готовится</small></button>
          </div>
          <div><span>Габариты</span><strong id="product-dimensions"></strong></div>
        </div>

        <div class="stage" id="stage">
          <img id="fallback-image" class="fallback-image is-hidden" alt="" draggable="false">
          <div id="layer-stack" class="layer-stack" role="img" aria-label=""></div>
          <div id="stage-status" class="stage-status" role="status" aria-live="polite">
            <span class="spinner"></span><strong>Собираем изображение</strong><small>Загружаем данные изделия</small>
          </div>
          <div id="stage-error" class="stage-error" hidden>
            <strong>Изображение временно недоступно</strong><small>Для этого вида ещё нет корректного визуального источника.</small><button type="button" id="retry">Повторить</button>
          </div>
          <span class="mode-badge" id="mode-badge">Фотореалистичная визуализация</span>
          <span class="compare-badge" id="compare-badge" hidden>Сохранённый вариант</span>
          <span class="interior-handle-note" id="scene-note" hidden></span>
        </div>

        <div class="viewer__actions">
          <button type="button" id="compare"><span>◐</span><b>Сравнить</b></button>
          <button type="button" id="share"><span>↗</span><b>Поделиться</b></button>
          <p id="visual-note">Оттенки на экране не заменяют физический образец.</p>
        </div>
      </section>

      <aside class="panel" id="configurator-controls" aria-label="Выбор отделок">
        <button class="panel-catalog-open" data-open-catalog type="button"><span>Модели коллекции</span><b>Выбрать другой предмет →</b></button>
        <div class="panel__head">
          <div><span id="product-status"></span><h1 id="product-name"></h1></div>
          <button id="reset" type="button">Сбросить</button>
        </div>
        <p class="product-description" id="product-description"></p>

        <label class="preset-select" id="preset-wrap">
          <span>Сочетания изделия</span>
          <select id="preset"></select>
        </label>

        <form id="controls" class="controls"></form>
        <div class="summary">
          <span>Код комплектации</span><strong id="configuration-id"></strong>
          <button type="button" id="copy">Скопировать код</button>
        </div>
        <p class="disclaimer">Цвет и фактура на экране могут отличаться от физического образца. Финальную отделку подтверждаем перед изготовлением.</p>
      </aside>
    </main>

    <dialog class="catalog" id="catalog" aria-labelledby="catalog-title">
      <div class="catalog__head"><div><span>${escapeHtml(collection.collectionId || `AUR-COL-${collectionNumber}`)}</span><h2 id="catalog-title">${escapeHtml(collectionDisplayName)}</h2></div><button type="button" id="catalog-close" aria-label="Закрыть">×</button></div>
      <p>Выберите предмет, чтобы сравнить отделки и увидеть его в интерьере.</p>
      <div id="catalog-grid" class="catalog__grid"></div>
    </dialog>

    <nav class="mobile-workspace-nav" aria-label="Навигация по редактору">
      <button type="button" data-jump="configurator-viewer"><span>01</span><b>Изделие</b></button>
      <button type="button" data-jump="configurator-controls"><span>02</span><b>Отделки</b></button>
    </nav>

    <div class="sr-only" id="live" aria-live="polite"></div>
  </div>
`;

bindStaticEvents();
renderCatalog();
await activateProduct(activeProductId, { useUrlOptions: true, replaceHistory: true });

async function loadCatalog() {
  const absoluteCollectionUrl = new URL(COLLECTION_URL, location.href);
  const [collectionResult, legacyResult] = await Promise.allSettled([
    fetchJson(absoluteCollectionUrl),
    fetchJson(new URL(LEGACY_CONFIG_URL, location.href)),
  ]);
  const legacy = legacyResult.status === 'fulfilled' ? legacyResult.value : null;
  if (collectionResult.status === 'fulfilled') {
    return { collection: augmentCollection(collectionResult.value, legacy), collectionUrl: absoluteCollectionUrl, legacyConfig: legacy };
  }
  if (!legacy) throw collectionResult.reason;
  return { collection: legacyCollection(legacy), collectionUrl: new URL(LEGACY_CONFIG_URL, location.href), legacyConfig: legacy };
}

function augmentCollection(source, legacy) {
  if (!legacy) return source;
  const externalGroups = legacyOptionGroups(legacy);
  Object.values(source.products || {}).forEach(product => {
    if (!product.manifestReference || product.familyId !== LEGACY_PRODUCT_ID) return;
    Object.entries(externalGroups).forEach(([groupId, externalGroup]) => {
      const summary = product.optionGroups?.[groupId] || {};
      product.optionGroups[groupId] = {
        ...externalGroup,
        ...summary,
        ...(groupId === 'HANDLE' ? { geometries:externalGroup.geometries } : { options:externalGroup.options }),
      };
    });
    if (normaliseManifestPresetCount(product.presets) === 0) product.presets = legacy.presets;
    if (!product.defaults || Object.keys(product.defaults).length === 0) product.defaults = legacy.presets?.[legacy.defaultPreset] || {};
  });
  return source;
}

function normaliseManifestPresetCount(presets) {
  return Array.isArray(presets) ? presets.length : Object.keys(presets || {}).length;
}

function legacyOptionGroups(config) {
  const toOptions = list => Object.fromEntries((list || []).map(item => [item.code, { ...item, enabled:item.enabled !== false && !item.disabled }]));
  const geometries = {};
  (config.optionGroups?.HANDLE_GEOMETRY || []).forEach(geometry => {
    const finishes = geometry.code === 'H0'
      ? (config.optionGroups?.HANDLE_FINISH || []).filter(item => item.code === 'HF00')
      : (config.optionGroups?.HANDLE_FINISH || []).filter(item => item.code !== 'HF00');
    geometries[geometry.code] = { ...geometry, enabled:geometry.enabled !== false && !geometry.disabled, options:toOptions(finishes) };
  });
  return {
    BODY:{ id:'BODY', status:'READY', options:toOptions(config.optionGroups?.BODY) },
    METAL:{ id:'METAL', status:'READY', options:toOptions(config.optionGroups?.METAL) },
    STONE:{ id:'STONE', status:'READY', options:toOptions(config.optionGroups?.STONE) },
    HANDLE:{ id:'HANDLE', status:'READY', geometries },
  };
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  return response.json();
}

function legacyCollection(config) {
  const externalGroups = legacyOptionGroups(config);
  return {
    schemaVersion:'2.0.0-legacy', collectionId:'FUR-AUR-COL01', collectionName:'AURBRUNE / Quiet Monumentality', status:'PILOT_VISUAL_ONLY',
    description:'Резервный режим каталога: доступен пилотный буфет.', catalogOrder:[LEGACY_PRODUCT_ID],
    products:{
      [LEGACY_PRODUCT_ID]:{
        productId:LEGACY_PRODUCT_ID, familyId:LEGACY_PRODUCT_ID, revisionId:config.product.id, name:config.product.name,
        category:{code:'STORAGE/SIDEBOARD',label:'Хранение · Буфет'}, description:'Пилотное изделие коллекции с пятью фасадными полями и независимой отделкой ручек.',
        dimensions:{status:'LOCKED',display:config.product.dimensions}, status:'EXTERNAL_LAYER_DEMO_READY', manifestReference:'/layers/manifest.json',
        availability:{catalog:true,configurator:{enabled:true,mode:'LAYERED_2_5D',readyGroups:['BODY','METAL','STONE','HANDLE'],pendingGroups:[]},order:{enabled:false,reason:'NOT_PRODUCTION_APPROVED'},scenes:{
          'SCN-PRODUCT-01':{available:true,status:'READY'}, 'SCN-INTERIOR-01':{available:true,status:'READY'}
        }},
        scenes:{'SCN-PRODUCT-01':{sceneId:'SCN-PRODUCT-01',role:'PRODUCT',status:'READY'},'SCN-INTERIOR-01':{sceneId:'SCN-INTERIOR-01',role:'INTERIOR_SINGLE',status:'READY'}},
        optionGroups:{
          ...externalGroups,
          UPHOLSTERY:{id:'UPHOLSTERY',status:'N_A'}, GLASS:{id:'GLASS',status:'N_A'},
        },
        defaults:{...config.presets[config.defaultPreset]}, presets:config.presets, blockers:['NOT_PRODUCTION_APPROVED'],
      }
    }
  };
}

function orderedProducts(source) {
  const order = source.catalogOrder || Object.keys(source.products || {});
  return order.map(id => source.products?.[id]).filter(product => product?.availability?.catalog !== false);
}

function getProduct(id) {
  return collection.products?.[id] || products.find(product => [product.productId, product.familyId, product.revisionId].includes(id)) || products[0];
}

function normalisePresets(product) {
  if (product.availability?.configurator?.enabled === false) return [];
  if (Array.isArray(product.presets)) return product.presets.map(item => [item.id, item]);
  return Object.entries(product.presets || {});
}

function fixedProductSceneVariants(product = activeProduct) {
  const handleGroup = product.optionGroups?.HANDLE;
  if (handleGroup?.status !== 'FIXED') return [];
  return Object.entries(handleGroup.geometries || {}).map(([code, geometry]) => {
    const scene = product.scenes?.[geometry.sceneId];
    if (!scene || scene.role !== 'PRODUCT' || scene.status !== 'FIXED') return null;
    return [code, { ...geometry, code, scene }];
  }).filter(Boolean);
}

function optionEntries(group) {
  if (!group?.options) return [];
  return Array.isArray(group.options) ? group.options.map(item => [item.code, item]) : Object.entries(group.options);
}

function enabledOptionEntries(group) {
  return optionEntries(group).filter(([, option]) => option.enabled !== false && !option.disabled);
}

function groupUsable(product, groupId, group = product.optionGroups?.[groupId]) {
  if (!group || !['READY','FIXED'].includes(group.status)) return false;
  if (group.status === 'FIXED') return true;
  return groupReady(product, groupId, group);
}

function groupReady(product, groupId, group = product.optionGroups?.[groupId]) {
  if (!group || group.status !== 'READY') return false;
  const readyGroups = product.availability?.configurator?.readyGroups;
  return !Array.isArray(readyGroups) || readyGroups.includes(groupId);
}

function groupInteractive(product, groupId, group = product.optionGroups?.[groupId], scene = sceneFor(viewMode, product)) {
  if (!groupReady(product, groupId, group) || scene?.status === 'FIXED') return false;
  if (Array.isArray(scene?.compositingOrder) && !scene.compositingOrder.includes(groupId)) return false;
  if (groupId === 'HANDLE') {
    const combinations = Object.entries(group.geometries || {}).reduce((total, [geometryId, geometry]) => {
      if (geometry.enabled === false || geometry.disabled) return total;
      if (geometryId === 'H0') return total + 1;
      return total + enabledOptionEntries(geometry).length;
    }, 0);
    return combinations > 1;
  }
  return enabledOptionEntries(group).length > 1;
}

function hasInteractiveControls(product = activeProduct) {
  if (product.availability?.configurator?.enabled === false) return false;
  const scene = sceneFor(viewMode, product);
  return GROUP_ORDER.some(groupId => groupInteractive(product, groupId, product.optionGroups?.[groupId], scene));
}

function defaultsFor(product) {
  if (product.availability?.configurator?.enabled === false) {
    const variants = fixedProductSceneVariants(product);
    if (variants.length < 2) return {};
    const requested = product.defaults?.handleGeometry;
    return { HANDLE_GEOMETRY:variants.some(([code]) => code === requested) ? requested : variants[0][0] };
  }
  const defaults = product.defaults || normalisePresets(product)[0]?.[1] || {};
  const result = {};
  GROUP_ORDER.forEach(groupId => {
    const group = product.optionGroups?.[groupId];
    if (!groupUsable(product, groupId, group)) return;
    if (groupId === 'HANDLE') {
      const geometries = group.geometries || {};
      const requestedGeometry = geometries[defaults.handleGeometry];
      const geometryCode = requestedGeometry && requestedGeometry.enabled !== false && !requestedGeometry.disabled
        ? defaults.handleGeometry
        : Object.entries(geometries).find(([, geometry]) => geometry.enabled !== false && !geometry.disabled)?.[0];
      if (!geometryCode) return;
      result.HANDLE_GEOMETRY = geometryCode;
      const options = geometries[geometryCode]?.options || {};
      result.HANDLE_FINISH = geometryCode === 'H0' ? 'HF00' : (defaults.handleFinish && options[defaults.handleFinish] ? defaults.handleFinish : firstEnabled(options));
      return;
    }
    const key = DEFAULT_KEYS[groupId];
    const options = enabledOptionEntries(group);
    const defaultOption = optionEntries(group).find(([code]) => code === defaults[key])?.[1];
    result[groupId] = defaultOption && defaultOption.enabled !== false && !defaultOption.disabled ? defaults[key] : options[0]?.[0];
  });
  if (result.HANDLE_FINISH && result.HANDLE_FINISH !== 'HF00') lastHandleFinish = result.HANDLE_FINISH;
  return result;
}

function firstEnabled(options) {
  return Object.entries(options || {}).find(([, option]) => option.enabled !== false && !option.disabled)?.[0];
}

function selectionStorageKey(productId) {
  return `aurbrune:${collection.collectionId || 'collection-01'}:${productId}`;
}

function rememberCurrentSelection() {
  if (!activeProductId || !selection) return;
  const values = { ...selection };
  rememberedSelections.set(activeProductId, values);
  try { sessionStorage.setItem(selectionStorageKey(activeProductId), JSON.stringify(values)); }
  catch { /* session storage may be disabled in an embedded configurator */ }
}

function restoredSelection(product) {
  const defaults = defaultsFor(product);
  let stored = rememberedSelections.get(product.productId);
  if (!stored) {
    try { stored = JSON.parse(sessionStorage.getItem(selectionStorageKey(product.productId)) || 'null'); }
    catch { stored = null; }
  }
  if (!stored || typeof stored !== 'object') return defaults;
  selection = { ...defaults };
  ['BODY','METAL','STONE','HANDLE_GEOMETRY','HANDLE_FINISH','UPHOLSTERY','GLASS'].forEach(key => {
    if (stored[key] && isValidSelection(key, stored[key])) selection[key] = stored[key];
  });
  enforceHandleSelection();
  return { ...selection };
}

function applyUrlOptions() {
  const params = new URLSearchParams(location.search);
  Object.entries(URL_KEYS).forEach(([key, param]) => {
    const value = params.get(param);
    if (value && isValidSelection(key, value)) selection[key] = value;
  });
  enforceHandleSelection();
}

function isValidSelection(key, value) {
  if (key === 'HANDLE_GEOMETRY') {
    if (fixedProductSceneVariants(activeProduct).some(([code]) => code === value)) return true;
    const handleGroup = activeProduct.optionGroups?.HANDLE;
    if (!groupReady(activeProduct, 'HANDLE', handleGroup)) return false;
    const geometry = handleGroup?.geometries?.[value];
    return Boolean(geometry && geometry.enabled !== false && !geometry.disabled);
  }
  if (key === 'HANDLE_FINISH') {
    if (!groupReady(activeProduct, 'HANDLE')) return false;
    const geometry = selection.HANDLE_GEOMETRY || activeProduct.defaults?.handleGeometry;
    const option = activeProduct.optionGroups?.HANDLE?.geometries?.[geometry]?.options?.[value];
    return Boolean(option && option.enabled !== false && !option.disabled);
  }
  if (!groupReady(activeProduct, key)) return false;
  const option = activeProduct.optionGroups?.[key]?.options?.[value];
  return Boolean(option && option.enabled !== false && !option.disabled);
}

function enforceHandleSelection() {
  if (!selection.HANDLE_GEOMETRY) return;
  const fixedVariants = fixedProductSceneVariants(activeProduct);
  if (fixedVariants.length) {
    if (!fixedVariants.some(([code]) => code === selection.HANDLE_GEOMETRY)) selection.HANDLE_GEOMETRY = fixedVariants[0][0];
    delete selection.HANDLE_FINISH;
    return;
  }
  if (selection.HANDLE_GEOMETRY === 'H0') selection.HANDLE_FINISH = 'HF00';
  else if (!isValidSelection('HANDLE_FINISH', selection.HANDLE_FINISH)) {
    const options = activeProduct.optionGroups?.HANDLE?.geometries?.[selection.HANDLE_GEOMETRY]?.options;
    selection.HANDLE_FINISH = options?.[lastHandleFinish]?.enabled !== false && options?.[lastHandleFinish] ? lastHandleFinish : firstEnabled(options);
  }
  if (selection.HANDLE_FINISH && selection.HANDLE_FINISH !== 'HF00') lastHandleFinish = selection.HANDLE_FINISH;
}

async function activateProduct(productId, { useUrlOptions = false, replaceHistory = true } = {}) {
  const version = ++productLoadVersion;
  ++renderVersion;
  const nextProductId = getProduct(productId).productId;
  if (activeProductId && activeProductId !== nextProductId) rememberCurrentSelection();
  activeProductId = nextProductId;
  activeProduct = getProduct(activeProductId);
  const panel = document.querySelector('.panel');
  if (panel) panel.scrollTop = 0;
  window.scrollTo(0, 0);
  selection = restoredSelection(activeProduct);
  if (useUrlOptions) applyUrlOptions();
  viewMode = resolveView(viewMode);
  compareSnapshot = null;
  showingComparison = false;
  rendererContext = null;
  renderProductUi();
  renderCatalog();
  if (replaceHistory) syncUrl();
  showLoading('Загружаем изделие', activeProduct.name);
  try {
    const nextContext = await createRendererContext(activeProduct);
    if (version !== productLoadVersion) return;
    rendererContext = nextContext;
    viewMode = resolveView(viewMode);
    syncViewUi();
    syncUrl();
    await renderComposition(selection);
  } catch (error) {
    console.error(error);
    if (version !== productLoadVersion) return;
    await showSceneFallback(currentScene(), { error });
  }
  if (version === productLoadVersion) emitEmbedEvent();
}

async function createRendererContext(product) {
  if (product.manifestReference) {
    const url = new URL(product.manifestReference, collectionUrl);
    return { type:'legacy', manifest:await fetchJson(url), baseUrl:url };
  }
  return { type:'collection', manifest:collection, product, baseUrl:collectionUrl };
}

function productScenes(product = activeProduct) {
  return Object.values(product.scenes || {});
}

function sceneAvailable(scene, product = activeProduct) {
  if (!scene) return false;
  const availability = product.availability?.scenes?.[scene.sceneId];
  return availability?.available !== false && !['PENDING_SOURCE_RENDER','PENDING_MASK_REVIEW'].includes(scene.status);
}

function sceneFor(view, product = activeProduct, values = selection) {
  const scenes = productScenes(product);
  if (view === 'product') {
    const variant = fixedProductSceneVariants(product).find(([code]) => code === values?.HANDLE_GEOMETRY)?.[1];
    return variant?.scene || scenes.find(scene => scene.role === 'PRODUCT');
  }
  return scenes.find(scene => scene.role === 'INTERIOR_SINGLE' && sceneAvailable(scene, product)) || scenes.find(scene => scene.role === 'INTERIOR_GROUP' && sceneAvailable(scene, product));
}

function resolveView(requested) {
  return requested === 'interior' && sceneAvailable(sceneFor('interior')) ? 'interior' : 'product';
}

function currentScene() {
  if (rendererContext?.type === 'legacy') {
    const id = viewMode === 'interior' ? 'SCN-INTERIOR-01' : 'SCN-PRODUCT-01';
    return rendererContext.manifest.scenes?.[id];
  }
  return sceneFor(viewMode);
}

function renderProductUi() {
  document.querySelector('#catalog-current').textContent = activeProduct.name;
  document.querySelector('#product-category').textContent = activeProduct.category?.label || activeProduct.category?.code || `${collectionShortName} ${collectionNumber}`;
  document.querySelector('#product-id').textContent = activeProduct.revisionId || activeProduct.productId;
  document.querySelector('#product-dimensions').textContent = activeProduct.dimensions?.display || 'Уточняются';
  document.querySelector('#product-name').textContent = activeProduct.name;
  document.querySelector('#product-description').textContent = activeProduct.description || 'Предмет коллекции AURBRUNE.';
  document.querySelector('#product-status').textContent = hasInteractiveControls() ? 'Настройка отделок' : 'Фотореалистичный вид';
  document.querySelector('#visual-note').textContent = 'Оттенки на экране не заменяют физический образец.';
  document.querySelector('#fallback-image').alt = `${activeProduct.name}, ${viewMode === 'interior' ? 'в интерьере' : 'предметный вид'}`;
  document.querySelector('#layer-stack').setAttribute('aria-label', `${activeProduct.name}, ${viewMode === 'interior' ? 'в интерьере' : 'предметный вид'}, выбранная комплектация ${configurationId()}`);
  document.title = `${activeProduct.name} — конфигуратор AURBRUNE`;
  document.querySelector('#configuration-id').textContent = configurationId();
  renderPresetSelect();
  renderControls();
  syncCompareUi();
  syncViewUi();
  const interactive = hasInteractiveControls();
  document.querySelector('#reset').hidden = !interactive;
  document.querySelector('#compare').hidden = !interactive;
}

function renderPresetSelect() {
  const entries = normalisePresets(activeProduct);
  const wrap = document.querySelector('#preset-wrap');
  wrap.hidden = entries.length === 0 || !hasInteractiveControls();
  const select = document.querySelector('#preset');
  select.innerHTML = `<option value="" disabled>Индивидуальная комплектация</option>${entries.map(([id, item]) => `<option value="${escapeHtml(id)}">${escapeHtml(id)} · ${escapeHtml(item.name || 'Preset')}</option>`).join('')}`;
  select.value = currentPresetId();
}

function renderControls() {
  const controls = document.querySelector('#controls');
  if (sceneFor(viewMode)?.status === 'FIXED') {
    const variants = viewMode === 'product' ? fixedProductSceneVariants(activeProduct) : [];
    const selector = variants.length > 1 ? renderFixedSceneControls(variants) : '';
    const note = variants.length > 1
      ? 'Выбирается один из отдельных проверенных исходных кадров. Материалы и отделка ручек внутри кадра не пересчитываются.'
      : 'В этом ракурсе отделки не переключаются. Вернитесь к предметному виду — выбранная комплектация сохранится.';
    controls.innerHTML = `${selector}<div class="fixed-control"><span>—</span><div><b>Кадр зафиксирован</b><small>${note}</small></div><em>фиксировано</em></div>`;
    controls.querySelectorAll('input').forEach(input => input.addEventListener('change', onOptionChange));
    return;
  }
  if (activeProduct.availability?.configurator?.enabled === false) {
    controls.innerHTML = '<div class="fixed-control"><span>—</span><div><b>Конфигуратор готовится</b><small>Для изделия пока доступен только проверенный визуальный источник.</small></div><em>pending</em></div>';
    return;
  }
  let number = 0;
  const blocks = [];
  GROUP_ORDER.forEach(groupId => {
    const group = activeProduct.optionGroups?.[groupId];
    if (!groupUsable(activeProduct, groupId, group)) return;
    number += 1;
    if (group.status === 'FIXED') {
      const publicNote = group.customerNote || group.displayNote || 'Фиксировано для этой модели';
      blocks.push(`<div class="fixed-control"><span>${String(number).padStart(2,'0')}</span><div><b>${GROUP_LABELS[groupId]}</b><small>${escapeHtml(publicNote)}</small></div><em>фиксировано</em></div>`);
      return;
    }
    if (!groupInteractive(activeProduct, groupId, group)) {
      const selected = groupId === 'HANDLE'
        ? group.geometries?.[selection.HANDLE_GEOMETRY]
        : optionEntries(group).find(([code]) => code === selection[groupId])?.[1];
      blocks.push(`<div class="fixed-control"><span>${String(number).padStart(2,'0')}</span><div><b>${GROUP_LABELS[groupId]}</b><small>${escapeHtml(selected?.label || group.customerNote || group.displayNote || 'Доступен один проверенный вариант')}</small></div><em>фиксировано</em></div>`);
      return;
    }
    if (groupId === 'HANDLE') {
      blocks.push(renderHandleControls(group, number));
      return;
    }
    const options = optionEntries(group);
    const selected = options.find(([code]) => code === selection[groupId]);
    blocks.push(renderOptionField(groupId, GROUP_LABELS[groupId], number, options, selected?.[1]?.label, group.customerNote || group.displayNote));
  });
  controls.innerHTML = blocks.join('');
  controls.querySelectorAll('input').forEach(input => input.addEventListener('change', onOptionChange));
}

function renderFixedSceneControls(variants) {
  const selected = variants.find(([code]) => code === selection.HANDLE_GEOMETRY)?.[1] || variants[0][1];
  return `<fieldset class="control fixed-scene-control">
    <legend><span>01</span><b>Готовые варианты ручек</b><small>${escapeHtml(selected.label || selected.code)} · отдельный исходный кадр</small></legend>
    <div class="options">
      ${variants.map(([code, variant]) => `<label class="option" title="${escapeHtml(variant.label || code)}">
        <input type="radio" name="FIXED_HANDLE_SCENE" value="${escapeHtml(code)}" ${selection.HANDLE_GEOMETRY === code ? 'checked' : ''}>
        <img src="${escapeHtml(assetSrc(variant.scene.assets?.background, collectionUrl) || '')}" alt="" loading="lazy" decoding="async">
        <span><b>${escapeHtml(code)}</b><small>${escapeHtml(variant.label || code)}</small></span>
        <em>fixed photo</em>
      </label>`).join('')}
    </div>
  </fieldset>`;
}

function renderHandleControls(group, number) {
  const geometries = Object.entries(group.geometries || {});
  const selectedGeometry = group.geometries?.[selection.HANDLE_GEOMETRY];
  const geometryBlock = renderOptionField('HANDLE_GEOMETRY', 'Форма ручек', number, geometries, selectedGeometry?.label, group.customerNote || group.displayNote);
  if (!selectedGeometry || selection.HANDLE_GEOMETRY === 'H0') return geometryBlock;
  const finishes = Object.entries(selectedGeometry.options || {});
  const selectedFinish = selectedGeometry.options?.[selection.HANDLE_FINISH];
  return `${geometryBlock}${renderOptionField('HANDLE_FINISH', 'Отделка ручек', `${number}.1`, finishes, selectedFinish?.label, 'Отделка ручек выбирается независимо от основного металла.')}`;
}

function renderOptionField(groupId, title, number, options, selectedLabel, note) {
  return `<fieldset class="control">
    <legend><span>${number}</span><b>${escapeHtml(title)}</b><small>${escapeHtml(selectedLabel || note || '')}</small></legend>
    <div class="options ${options.length > 5 ? 'options--dense' : ''}">
      ${options.map(([code, option]) => {
        const disabled = option.enabled === false || option.disabled;
        return `<label class="option ${disabled ? 'is-disabled' : ''}" title="${escapeHtml(option.customerNote || option.displayNote || option.label || code)}">
          <input type="radio" name="${groupId}" value="${escapeHtml(code)}" ${selection[groupId] === code ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
          <i style="--swatch:${swatch(code)}"></i>
          <span><b>${escapeHtml(code)}</b><small>${escapeHtml(option.label || code)}</small></span>
          ${disabled ? '<em>готовится</em>' : ''}
        </label>`;
      }).join('')}
    </div>
  </fieldset>`;
}

function onOptionChange(event) {
  if (event.target.name === 'FIXED_HANDLE_SCENE') {
    selection.HANDLE_GEOMETRY = event.target.value;
    delete selection.HANDLE_FINISH;
  } else selection[event.target.name] = event.target.value;
  if (event.target.name === 'HANDLE_GEOMETRY') {
    if (selection.HANDLE_GEOMETRY === 'H0') selection.HANDLE_FINISH = 'HF00';
    else {
      const options = activeProduct.optionGroups?.HANDLE?.geometries?.[selection.HANDLE_GEOMETRY]?.options;
      selection.HANDLE_FINISH = options?.[lastHandleFinish] && options[lastHandleFinish].enabled !== false ? lastHandleFinish : firstEnabled(options);
    }
  }
  if (event.target.name === 'HANDLE_FINISH' && selection.HANDLE_FINISH !== 'HF00') lastHandleFinish = selection.HANDLE_FINISH;
  showingComparison = false;
  renderProductUi();
  updateState();
}

function renderCatalog() {
  const grid = document.querySelector('#catalog-grid');
  if (!grid) return;
  grid.innerHTML = products.map((product, index) => `
    <button type="button" data-product="${escapeHtml(product.productId)}" class="catalog-card ${product.productId === activeProductId ? 'is-active' : ''}">
      ${catalogThumbnail(product) ? `<img src="${escapeHtml(catalogThumbnail(product))}" alt="" loading="lazy" decoding="async">` : '<i aria-hidden="true">A</i>'}
      <span>${String(index + 1).padStart(2, '0')} · ${escapeHtml(product.productId)}</span>
      <strong>${escapeHtml(product.name)}</strong>
      <small>${escapeHtml(product.category?.label || `AURBRUNE · ${collectionShortName} ${collectionNumber}`)}</small>
      <em>${product.availability?.configurator?.enabled === false ? 'Посмотреть' : 'Настроить'} →</em>
    </button>`).join('');
  grid.querySelectorAll('[data-product]').forEach(button => button.addEventListener('click', async () => {
    document.querySelector('#catalog').close();
    viewMode = 'product';
    await activateProduct(button.dataset.product);
    document.querySelector('#live').textContent = `Выбрано изделие ${activeProduct.name}`;
  }));
  renderProductRail();
}

function renderProductRail() {
  const rail = document.querySelector('#product-rail');
  if (!rail) return;
  rail.innerHTML = products.map((product, index) => `
    <button type="button" data-rail-product="${escapeHtml(product.productId)}" class="product-chip ${product.productId === activeProductId ? 'is-active' : ''}" aria-current="${product.productId === activeProductId ? 'true' : 'false'}">
      ${catalogThumbnail(product) ? `<img src="${escapeHtml(catalogThumbnail(product))}" alt="" loading="lazy" decoding="async">` : '<i aria-hidden="true">A</i>'}
      <span><small>${String(index + 1).padStart(2, '0')}</small><strong>${escapeHtml(product.name)}</strong><em>${escapeHtml(product.category?.label || 'AURBRUNE')}</em></span>
    </button>`).join('');
  rail.querySelectorAll('[data-rail-product]').forEach(button => button.addEventListener('click', async () => {
    if (button.dataset.railProduct === activeProductId) return;
    viewMode = 'product';
    await activateProduct(button.dataset.railProduct);
    document.querySelector('#live').textContent = `Выбрано изделие ${activeProduct.name}`;
  }));
  const active = rail.querySelector('.product-chip.is-active');
  if (active) {
    const first = active === rail.firstElementChild;
    rail.scrollTo({ left:first ? 0 : Math.max(0, active.offsetLeft - rail.clientWidth / 2 + active.clientWidth / 2), behavior:'smooth' });
  }
}

function catalogThumbnail(product) {
  if (product.thumbnail) return assetSrc(product.thumbnail, collectionUrl);
  if (product.manifestReference && (product.familyId === LEGACY_PRODUCT_ID || product.productId === LEGACY_PRODUCT_ID)) {
    return legacyConfig?.fallbackImage ? new URL(legacyConfig.fallbackImage, location.href).href : new URL('/fallback/beauty.png', location.href).href;
  }
  const scene = Object.values(product.scenes || {}).find(item => item.role === 'PRODUCT');
  const node = scene?.assets?.background || (typeof scene?.sourceImage === 'string' ? {src:scene.sourceImage} : scene?.sourceImage);
  return assetSrc(node, collectionUrl);
}

function currentPresetId() {
  return normalisePresets(activeProduct).find(([, preset]) => presetMatches(preset))?.[0] || '';
}

function presetMatches(preset) {
  return (!selection.BODY || selection.BODY === preset.body) && (!selection.METAL || selection.METAL === preset.metal) && (!selection.STONE || selection.STONE === preset.stone)
    && (!selection.HANDLE_GEOMETRY || selection.HANDLE_GEOMETRY === preset.handleGeometry) && (!selection.HANDLE_FINISH || selection.HANDLE_FINISH === preset.handleFinish)
    && (!selection.UPHOLSTERY || selection.UPHOLSTERY === preset.upholstery) && (!selection.GLASS || selection.GLASS === preset.glass);
}

function applyPreset(id) {
  const preset = normalisePresets(activeProduct).find(([presetId]) => presetId === id)?.[1];
  if (!preset) return;
  const values = { BODY:preset.body, METAL:preset.metal, STONE:preset.stone, HANDLE_GEOMETRY:preset.handleGeometry, HANDLE_FINISH:preset.handleFinish, UPHOLSTERY:preset.upholstery, GLASS:preset.glass };
  Object.entries(values).forEach(([key, value]) => { if (value && isValidSelection(key, value)) selection[key] = value; });
  enforceHandleSelection();
  showingComparison = false;
  renderProductUi();
  updateState();
}

function configurationId(values = selection) {
  const parts = [activeProduct.revisionId || activeProduct.productId];
  ['BODY','METAL','STONE'].forEach(key => { if (values[key]) parts.push(values[key]); });
  if (values.HANDLE_GEOMETRY) {
    parts.push(values.HANDLE_GEOMETRY);
    if (groupReady(activeProduct, 'HANDLE')) parts.push(values.HANDLE_GEOMETRY === 'H0' ? 'HF00' : values.HANDLE_FINISH);
  }
  ['UPHOLSTERY','GLASS'].forEach(key => { if (values[key]) parts.push(values[key]); });
  return parts.filter(Boolean).join('__');
}

function syncUrl() {
  const url = new URL(location.href);
  url.searchParams.set('product', activeProduct.productId);
  url.searchParams.set('view', viewMode);
  Object.entries(URL_KEYS).forEach(([key, param]) => {
    const value = key === 'HANDLE_FINISH' && groupReady(activeProduct, 'HANDLE') && selection.HANDLE_GEOMETRY === 'H0' ? 'HF00' : selection[key];
    if (value) url.searchParams.set(param, value); else url.searchParams.delete(param);
  });
  history.replaceState(null, '', url);
  return url;
}

function updateState() {
  rememberCurrentSelection();
  document.querySelector('#configuration-id').textContent = configurationId();
  document.querySelector('#preset').value = currentPresetId();
  syncUrl();
  syncCompareUi();
  syncViewUi();
  renderComposition(showingComparison && compareSnapshot ? compareSnapshot : selection);
  emitEmbedEvent();
}

function emitEmbedEvent() {
  if (window.parent === window) return;
  const params = new URLSearchParams(location.search);
  const requested = params.get('parentOrigin');
  if (!requested) return;
  try {
    const targetOrigin = new URL(requested).origin;
    if ((collection.integration?.allowedParentOrigins || legacyConfig?.integration?.allowedParentOrigins || []).includes(targetOrigin)) {
      window.parent.postMessage({ type:'aurbrune:configuration-change', collectionId:collection.collectionId, productId:activeProduct.productId, revisionId:activeProduct.revisionId, configurationId:configurationId(), values:{...selection}, view:viewMode }, targetOrigin);
    }
  } catch { /* invalid parent origin */ }
}

function syncViewUi() {
  const interior = sceneFor('interior');
  const interiorButton = document.querySelector('[data-view="interior"]');
  const available = sceneAvailable(interior);
  interiorButton.disabled = !available;
  interiorButton.innerHTML = available ? 'В интерьере' : 'В интерьере <small>готовится</small>';
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === viewMode)));
  const scene = sceneFor(viewMode);
  const note = scene?.customerNote || scene?.displayNote || '';
  const handleUnsupported = viewMode === 'interior' && groupReady(activeProduct, 'HANDLE') && selection.HANDLE_GEOMETRY && !sceneSupportsHandle(scene, selection.HANDLE_GEOMETRY);
  const noteElement = document.querySelector('#scene-note');
  noteElement.hidden = !(note || handleUnsupported);
  noteElement.textContent = handleUnsupported ? 'Для точного сравнения ручек откройте вид «Предмет».' : note || '';
}

function sceneSupportsHandle(scene, geometry) {
  if (!scene) return false;
  if (scene.supportedHandleGeometry) return scene.supportedHandleGeometry.includes(geometry);
  return scene.compositingOrder?.includes('HANDLE') || !activeProduct.optionGroups?.HANDLE;
}

async function selectView(nextView) {
  if (nextView === 'interior' && !sceneAvailable(sceneFor('interior'))) return;
  viewMode = nextView === 'interior' ? 'interior' : 'product';
  renderProductUi();
  syncUrl();
  await renderComposition(showingComparison && compareSnapshot ? compareSnapshot : selection);
  emitEmbedEvent();
}

function sceneSources(values) {
  if (!rendererContext) return [];
  if (rendererContext.type === 'legacy') return legacySceneSources(values);
  const scene = sceneFor(viewMode);
  if (!scene) throw new Error(`Scene ${viewMode} unavailable`);
  const order = scene.compositingOrder || ['background','base'];
  return order.map(layer => {
    if (layer === 'background' || layer === 'base') return assetSrc(scene.assets?.[layer], rendererContext.baseUrl);
    const sceneGroup = (scene.zones || scene.optionGroups)?.[layer];
    const group = sceneGroup || activeProduct.optionGroups?.[layer];
    if (layer === 'HANDLE') {
      const geometry = values.HANDLE_GEOMETRY || scene.defaults?.handleGeometry;
      const finish = geometry === 'H0' ? 'HF00' : (values.HANDLE_FINISH || scene.defaults?.handleFinish);
      return assetSrc(group?.geometries?.[geometry]?.options?.[finish], rendererContext.baseUrl);
    }
    const optionCode = values[layer] || scene.defaults?.[DEFAULT_KEYS[layer]];
    return assetSrc(group?.options?.[optionCode], rendererContext.baseUrl);
  }).filter(Boolean);
}

function legacySceneSources(values) {
  const manifest = rendererContext.manifest;
  const id = viewMode === 'interior' ? 'SCN-INTERIOR-01' : 'SCN-PRODUCT-01';
  const scene = manifest.scenes?.[id];
  if (!scene) throw new Error(`Legacy scene ${id} unavailable`);
  const zones = scene.zones || manifest.zonesByScene?.[scene.zoneSet || id] || manifest.zones;
  return (scene.compositingOrder || ['background','base','BODY','METAL','STONE','HANDLE']).map(layer => {
    if (layer === 'background' || layer === 'base') {
      const reference = scene[layer] || `assets.${layer}`;
      return assetSrc(typeof reference === 'string' ? getByPath(manifest, reference) : reference, rendererContext.baseUrl);
    }
    if (layer === 'HANDLE') {
      const finish = values.HANDLE_GEOMETRY === 'H0' ? 'HF00' : values.HANDLE_FINISH;
      return assetSrc(zones?.HANDLE?.geometries?.[values.HANDLE_GEOMETRY]?.options?.[finish], rendererContext.baseUrl);
    }
    return assetSrc(zones?.[layer]?.options?.[values[layer]], rendererContext.baseUrl);
  }).filter(Boolean);
}

function assetSrc(node, baseUrl) {
  const asset = node?.asset || node;
  if (!asset?.src) return null;
  const url = new URL(asset.src, new URL('.', baseUrl));
  if (asset.sha256) url.searchParams.set('v', asset.sha256.slice(0, 12));
  return url.href;
}

function getByPath(object, path) {
  return String(path).split('.').reduce((value, key) => value?.[key], object);
}

function preload(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Не загружен слой ${src}`));
    image.src = src;
  });
}

async function renderComposition(values) {
  if (!rendererContext) return;
  const version = ++renderVersion;
  showLoading('Применяем отделки', configurationId(values));
  try {
    const sources = sceneSources(values);
    if (sources.length === 0) throw new Error('No compositing sources');
    const images = await Promise.all(sources.map(preload));
    if (version !== renderVersion) return;
    const fragment = document.createDocumentFragment();
    images.forEach((image, index) => {
      image.className = 'layer'; image.alt = ''; image.draggable = false; image.dataset.layerIndex = index; fragment.append(image);
    });
    document.querySelector('#layer-stack').replaceChildren(fragment);
    const fallback = document.querySelector('#fallback-image');
    fallback.classList.add('is-hidden');
    fallback.alt = '';
    fallback.setAttribute('aria-hidden', 'true');
    document.querySelector('#layer-stack').removeAttribute('aria-hidden');
    hideLoading();
    document.querySelector('#stage-error').hidden = true;
    const scene = currentScene();
    const canvas = scene?.canvas || rendererContext.manifest.canvas || {width:1536,height:1024};
    document.querySelector('#stage').style.aspectRatio = `${canvas.width || 1536} / ${canvas.height || 1024}`;
    const contractScene = sceneFor(viewMode);
    const layered = contractScene?.status === 'READY' && sources.length > 1;
    document.querySelector('#mode-badge').textContent = `${viewMode === 'interior' ? 'В интерьере' : 'Предмет'} · фотореализм`;
    document.querySelector('#visual-note').textContent = layered
      ? 'Выбранные отделки показаны в едином фотореалистичном кадре. Оттенки на экране не заменяют физический образец.'
      : 'Фотореалистичный вид изделия. Оттенки на экране не заменяют физический образец.';
  } catch (error) {
    console.error(error);
    if (version !== renderVersion) return;
    await showSceneFallback(currentScene(), { error });
  }
}

async function showSceneFallback(scene, { error } = {}) {
  const source = scene?.assets?.background || scene?.sourceImage;
  let src = assetSrc(typeof source === 'string' ? {src:source} : source, rendererContext?.baseUrl || collectionUrl);
  if (!src && (activeProduct.familyId === LEGACY_PRODUCT_ID || activeProduct.productId === LEGACY_PRODUCT_ID) && viewMode === 'product') src = legacyConfig?.fallbackImage ? new URL(legacyConfig.fallbackImage, location.href).href : null;
  if (!src) {
    hideLoading();
    document.querySelector('#stage-error').hidden = false;
    document.querySelector('#stage-error small').textContent = 'Не удалось собрать этот вид. Повторите загрузку.';
    document.querySelector('#layer-stack').replaceChildren();
    document.querySelector('#fallback-image').classList.add('is-hidden');
    document.querySelector('#mode-badge').textContent = 'Визуализация недоступна';
    return;
  }
  try {
    await preload(src);
    const image = document.querySelector('#fallback-image');
    image.src = src; image.alt = `${activeProduct.name}, ${viewMode === 'interior' ? 'интерьер' : 'предметный вид'}`; image.classList.remove('is-hidden'); image.removeAttribute('aria-hidden');
    const layerStack = document.querySelector('#layer-stack');
    layerStack.replaceChildren();
    layerStack.setAttribute('aria-hidden', 'true');
    hideLoading();
    document.querySelector('#stage-error').hidden = true;
    document.querySelector('#mode-badge').textContent = `${viewMode === 'interior' ? 'В интерьере' : 'Предмет'} · фотореализм`;
    document.querySelector('#visual-note').textContent = 'Фотореалистичный вид изделия. Оттенки на экране не заменяют физический образец.';
    const canvas = scene?.canvas;
    if (canvas?.width && canvas?.height) document.querySelector('#stage').style.aspectRatio = `${canvas.width} / ${canvas.height}`;
  } catch (fallbackError) {
    hideLoading();
    document.querySelector('#stage-error').hidden = false;
    document.querySelector('#stage-error small').textContent = fallbackError.message;
  }
}

function showLoading(title, detail) {
  const status = document.querySelector('#stage-status');
  status.classList.remove('is-hidden');
  status.querySelector('strong').textContent = title;
  status.querySelector('small').textContent = detail || '';
  document.querySelector('#stage-error').hidden = true;
}

function hideLoading() {
  document.querySelector('#stage-status').classList.add('is-hidden');
}

function syncCompareUi() {
  const button = document.querySelector('#compare');
  const badge = document.querySelector('#compare-badge');
  badge.hidden = !showingComparison;
  button.querySelector('b').textContent = !compareSnapshot ? 'Сравнить' : showingComparison ? 'Текущий вариант' : 'Сохранённый вариант';
  button.classList.toggle('is-active', showingComparison);
}

function bindStaticEvents() {
  document.querySelectorAll('[data-open-catalog]').forEach(button => button.addEventListener('click', () => document.querySelector('#catalog').showModal()));
  document.querySelector('#catalog-close').addEventListener('click', () => document.querySelector('#catalog').close());
  document.querySelector('#catalog').addEventListener('click', event => { if (event.target === event.currentTarget) event.currentTarget.close(); });
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => selectView(button.dataset.view)));
  document.querySelector('#preset').addEventListener('change', event => applyPreset(event.target.value));
  document.querySelector('#reset').addEventListener('click', () => {
    selection = defaultsFor(activeProduct); compareSnapshot = null; showingComparison = false; renderProductUi(); updateState();
  });
  document.querySelector('#retry').addEventListener('click', () => activateProduct(activeProductId, { useUrlOptions:true }));
  document.querySelector('#compare').addEventListener('click', () => {
    if (!compareSnapshot) {
      compareSnapshot = { ...selection }; showingComparison = false;
      document.querySelector('#live').textContent = 'Вариант сохранён. Измените отделки для сравнения.';
    } else {
      showingComparison = !showingComparison;
      renderComposition(showingComparison ? compareSnapshot : selection);
    }
    syncCompareUi();
  });
  document.querySelector('#copy').addEventListener('click', async event => {
    try { await navigator.clipboard.writeText(configurationId()); event.currentTarget.textContent = 'Код скопирован'; }
    catch { event.currentTarget.textContent = configurationId(); }
    setTimeout(() => { event.currentTarget.textContent = 'Скопировать код'; }, 1500);
  });
  document.querySelector('#share').addEventListener('click', async event => {
    const payload = { title:activeProduct.name, text:`${activeProduct.name}: ${configurationId()}`, url:location.href };
    try {
      if (navigator.share) await navigator.share(payload); else await navigator.clipboard.writeText(location.href);
      event.currentTarget.querySelector('b').textContent = navigator.share ? 'Отправлено' : 'Ссылка скопирована';
    } catch (error) { if (error?.name !== 'AbortError') document.querySelector('#live').textContent = 'Не удалось поделиться ссылкой.'; }
    finally { setTimeout(() => { event.currentTarget.querySelector('b').textContent = 'Поделиться'; }, 1500); }
  });
  document.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', () => {
    const target = document.querySelector(`#${button.dataset.jump}`);
    target?.scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start' });
  }));
}

function swatch(code) {
  if (SWATCHES[code]) return SWATCHES[code];
  let hash = 0; for (const char of String(code)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(hash) % 360} 18% 48%)`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[character]));
}
