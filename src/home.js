import './home.css';

const app = document.querySelector('#app');

let site;
let registry;

try {
  [site, registry] = await Promise.all([
    fetchJson('/content/site.json'),
    fetchJson('/collections/index.json'),
  ]);
} catch (error) {
  app.innerHTML = `
    <main class="site-fatal">
      <span class="halo-mark" aria-hidden="true"><b>A</b></span>
      <h1>AURBRUNE</h1>
      <p>Не удалось загрузить содержание сайта.</p>
      <button type="button" data-reload>Повторить</button>
    </main>`;
  document.querySelector('[data-reload]')?.addEventListener('click', () => location.reload());
  throw error;
}

const activeCollection = registry.collections.find((item) => item.slug === registry.defaultCollection)
  || registry.collections[0];
const collections = registry.collections || [];
const products = activeCollection.products || [];
const configuratorUrl = activeCollection.configurator || '/configurator/brune-01/';
const heroScenes = [
  { src: '/media/collection_01/living.webp', label: 'Гостиная BRUNE 01' },
  { src: '/media/collection_01/dining.webp', label: 'Столовая BRUNE 01' },
  { src: '/media/collection_01/bedroom.webp', label: 'Спальня BRUNE 01' },
];

document.title = 'AURBRUNE — материя принимает форму';
document.documentElement.classList.add('site-page');

app.innerHTML = `
  <a class="site-skip" href="#main-content">Перейти к содержанию</a>
  <div class="site-shell">
    <header class="site-header" id="site-header">
      <a class="site-brand" href="/" aria-label="AURBRUNE — главная">
        ${brandMark()}
        <span><strong>${escapeHtml(site.brand.name)}</strong><small>${escapeHtml(site.brand.descriptor)}</small></span>
      </a>

      <nav class="site-nav" aria-label="Основная навигация">
        ${site.navigation.map((item) => `<a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`).join('')}
      </nav>

      <a class="header-cta" href="${escapeHtml(configuratorUrl)}"><span>Конфигуратор</span><i aria-hidden="true">↗</i></a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="mobile-menu"><span>Меню</span><i></i></button>
    </header>

    <div class="mobile-menu" id="mobile-menu" hidden>
      <div class="mobile-menu__meta"><span>AURBRUNE</span><small>Навигация</small></div>
      <nav aria-label="Мобильная навигация">
        ${site.navigation.map((item, index) => `<a href="${escapeHtml(item.href)}"><span>0${index + 1}</span>${escapeHtml(item.label)}</a>`).join('')}
      </nav>
      <a class="button button--light" href="${escapeHtml(configuratorUrl)}">Открыть конфигуратор <span>↗</span></a>
    </div>

    <main id="main-content">
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-media" aria-live="off">
          ${heroScenes.map((scene, index) => `<img src="${scene.src}" alt="${escapeHtml(scene.label)}" ${index === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" data-hero-image="${index}" class="${index === 0 ? 'is-active' : ''}" aria-hidden="${index === 0 ? 'false' : 'true'}">`).join('')}
          <div class="hero-shade"></div>
        </div>

        <div class="hero-copy">
          <p class="eyebrow hero-eyebrow">${escapeHtml(site.hero.eyebrow)}</p>
          <h1 id="hero-title">${escapeHtml(site.hero.title)}</h1>
          <p class="hero-lead">${escapeHtml(site.hero.lead)}</p>
          <div class="hero-actions">
            <a class="button button--light" href="#collection-01">${escapeHtml(site.hero.primaryAction)} <span>↓</span></a>
            <a class="text-link text-link--light" href="${escapeHtml(configuratorUrl)}">${escapeHtml(site.hero.secondaryAction)} <span>↗</span></a>
          </div>
        </div>

        <div class="hero-scenes" aria-label="Сменить интерьер">
          ${heroScenes.map((scene, index) => `<button type="button" data-hero="${index}" aria-label="${escapeHtml(scene.label)}" aria-pressed="${index === 0 ? 'true' : 'false'}"><span>0${index + 1}</span><i></i></button>`).join('')}
          <button class="hero-autoplay" type="button" data-hero-autoplay aria-label="Приостановить автоматическую смену интерьеров" aria-pressed="false"><span data-autoplay-label>Пауза</span><i aria-hidden="true">Ⅱ</i></button>
        </div>

        <div class="hero-footer">
          <span>Made to order</span><i></i><span>Metal · Wood · Stone</span><i></i><span>Moscow</span>
        </div>
      </section>

      <section class="manifesto section" aria-labelledby="manifesto-title">
        <div class="section-index" data-reveal><span>00</span><small>${escapeHtml(site.manifesto.eyebrow)}</small></div>
        <div class="manifesto-copy" data-reveal>
          <h2 id="manifesto-title">${escapeHtml(site.manifesto.title)}</h2>
          <div class="manifesto-body"><p>${escapeHtml(site.manifesto.body)}</p><span class="assay-mark" aria-label="Фирменное клеймо AURBRUNE"><b>AB</b><small>MOSCOW<br>01</small></span></div>
        </div>
      </section>

      <section class="collection-feature" id="collection-01" aria-labelledby="collection-title">
        <div class="collection-feature__image" data-reveal>
          <img src="/media/collection_01/dining.webp" alt="Обеденная группа и буфет коллекции BRUNE 01" loading="lazy" decoding="async">
          <span>Interior 04 / 07</span>
        </div>
        <div class="collection-feature__copy" data-reveal>
          <p class="eyebrow">Коллекция ${escapeHtml(activeCollection.number)}</p>
          <h2 id="collection-title"><span>${escapeHtml(activeCollection.name)}</span>${escapeHtml(activeCollection.subtitle)}</h2>
          <p>${escapeHtml(activeCollection.description)}</p>
          <dl>
            <div><dt>${activeCollection.productCount}</dt><dd>предметов</dd></div>
            <div><dt>${activeCollection.sceneCount}</dt><dd>интерьеров</dd></div>
            <div><dt>${escapeHtml(activeCollection.year)}</dt><dd>первая редакция</dd></div>
          </dl>
          <div class="collection-actions">
            <a class="button button--dark" href="${escapeHtml(configuratorUrl)}">Настроить предмет <span>↗</span></a>
            <a class="text-link" href="#objects">Смотреть коллекцию <span>↓</span></a>
          </div>
        </div>
      </section>

      <section class="objects section" id="objects" aria-labelledby="objects-title">
        <div class="section-heading" data-reveal>
          <div class="section-index"><span>01</span><small>Предметы</small></div>
          <div><p class="eyebrow">BRUNE 01 · ${products.length} моделей</p><h2 id="objects-title">Одна коллекция.<br>Цельный интерьер.</h2></div>
          <p>Каждая модель существует отдельно и одновременно является частью общей архитектуры коллекции.</p>
        </div>
        <div class="product-grid">
          ${products.map((product, index) => productCard(product, index, configuratorUrl)).join('')}
        </div>
      </section>

      <section class="materials" id="materials" aria-labelledby="materials-title">
        <div class="materials-visual" data-reveal>
          ${site.materials.map((material, index) => `<img class="material-preview ${index === 0 ? 'is-active' : ''}" src="${escapeHtml(material.image)}" alt="Буфет BRUNE 01: ${escapeHtml(material.caption || material.name)}" loading="lazy" decoding="async" data-material-image="${index}" aria-hidden="${index === 0 ? 'false' : 'true'}">`).join('')}
          <div class="materials-lens" id="materials-lens" aria-hidden="true"></div>
          <span class="materials-visual__caption" id="material-caption">${escapeHtml(site.materials[0].caption || 'Material study / BRUNE 01')}</span>
        </div>
        <div class="materials-panel" data-reveal>
          <div class="section-index"><span>02</span><small>Материалы</small></div>
          <p class="eyebrow">Material library</p>
          <h2 id="materials-title">Поверхность — это часть конструкции.</h2>
          <div class="material-list">
            ${site.materials.map((material, index) => materialButton(material, index)).join('')}
          </div>
          <div class="material-detail" id="material-detail" aria-live="polite">
            <p>${escapeHtml(site.materials[0].description)}</p>
            <span>${escapeHtml(site.materials[0].finish)}</span>
          </div>
        </div>
      </section>

      <section class="config-story section" aria-labelledby="config-title">
        <div class="config-story__head" data-reveal>
          <div class="section-index"><span>03</span><small>Конфигуратор</small></div>
          <div><p class="eyebrow">Photoreal configuration</p><h2 id="config-title">Вы видите не образец цвета, а свой предмет.</h2></div>
          <a class="button button--dark" href="${escapeHtml(configuratorUrl)}">Перейти в редактор <span>↗</span></a>
        </div>
        <div class="config-story__visual" data-reveal>
          <img src="/media/collection_01/living.webp" alt="Предметы BRUNE 01 с настраиваемыми отделками в интерьере" loading="lazy" decoding="async">
          <ol>
            <li><span>01</span><b>Модель</b></li>
            <li><span>02</span><b>Корпус</b></li>
            <li><span>03</span><b>Металл</b></li>
            <li><span>04</span><b>Камень</b></li>
            <li><span>05</span><b>Ручки</b></li>
          </ol>
        </div>
      </section>

      <section class="collection-world" id="collections" aria-labelledby="collections-title">
        <div class="collection-world__head section" data-reveal>
          <div class="section-index"><span>04</span><small>Мир AURBRUNE</small></div>
          <div><p class="eyebrow">Collection system</p><h2 id="collections-title">Не одна линия.<br>Язык коллекций.</h2></div>
          <p>Каждая следующая коллекция исследует другой характер материала, сохраняя точность AURBRUNE.</p>
        </div>
        <div class="collection-rail">
          ${collections.map((collection) => collectionCard(collection)).join('')}
        </div>
      </section>

      <section class="interiors section" aria-labelledby="interiors-title">
        <div class="section-heading" data-reveal>
          <div class="section-index"><span>05</span><small>В интерьере</small></div>
          <div><p class="eyebrow">Complete environments</p><h2 id="interiors-title">Предметы начинают звучать вместе.</h2></div>
          <p>Мы показываем коллекцию и как набор самостоятельных объектов, и как законченную пространственную композицию.</p>
        </div>
        <div class="interior-grid">
          ${heroScenes.map((scene, index) => `<figure data-reveal><img src="${scene.src}" alt="${escapeHtml(scene.label)}" loading="lazy" decoding="async"><figcaption><span>0${index + 1}</span>${escapeHtml(scene.label.replace(' BRUNE 01', ''))}</figcaption></figure>`).join('')}
        </div>
      </section>

      <section class="atelier section" id="atelier" aria-labelledby="atelier-title">
        <div class="atelier-head" data-reveal>
          <div class="section-index"><span>06</span><small>Ателье</small></div>
          <div><p class="eyebrow">From image to object</p><h2 id="atelier-title">Красиво — недостаточно.<br>Предмет должен быть изготовим.</h2></div>
        </div>
        <div class="process-grid">
          ${site.process.map((item) => `<article data-reveal><span>${escapeHtml(item.number)}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.text)}</p></article>`).join('')}
        </div>
      </section>

      <section class="final-cta" aria-labelledby="final-title">
        <img src="/media/collection_01/bedroom.webp" alt="Спальня BRUNE 01" loading="lazy" decoding="async">
        <div class="final-cta__shade"></div>
        <div class="final-cta__copy" data-reveal>
          <p class="eyebrow">AURBRUNE · BRUNE 01</p>
          <h2 id="final-title">Соберите свой вариант коллекции.</h2>
          <a class="button button--light" href="${escapeHtml(configuratorUrl)}">Открыть конфигуратор <span>↗</span></a>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="site-footer__brand">${brandMark()}<strong>AURBRUNE</strong></div>
      <div><span>Collection furniture</span><span>Architectural metal</span><span>Moscow · 2026</span></div>
      <div><a href="#collections">Коллекции</a><a href="#materials">Материалы</a><a href="${escapeHtml(configuratorUrl)}">Конфигуратор ↗</a></div>
      <p>Тестовая версия. Контакты и юридическая информация подключаются перед публичным запуском.</p>
    </footer>
  </div>
`;

bindHomeInteractions();

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

function brandMark() {
  return '<span class="halo-mark" aria-hidden="true"><b>A</b><i></i></span>';
}

function productCard(product, index, baseUrl) {
  const url = new URL(baseUrl, location.origin);
  url.searchParams.set('product', product.id);
  const responsiveSource = product.image2x
    ? ` srcset="${escapeHtml(product.image)} 720w, ${escapeHtml(product.image2x)} ${Number(product.image2xWidth) || 1440}w" sizes="(max-width: 820px) 100vw, (max-width: 1180px) 50vw, 58vw"`
    : '';
  return `
    <article class="product-card" data-reveal>
      <a href="${escapeHtml(url.pathname + url.search)}" aria-label="Настроить ${escapeHtml(product.name)}">
        <span class="product-card__image"><img src="${escapeHtml(product.image)}"${responsiveSource} alt="${escapeHtml(product.name)} BRUNE 01" loading="lazy" decoding="async"><i>Настроить ↗</i></span>
        <span class="product-card__meta"><small>${String(index + 1).padStart(2, '0')} · ${escapeHtml(product.category)}</small><strong>${escapeHtml(product.name)}</strong><em>${escapeHtml(product.id)}</em></span>
      </a>
    </article>`;
}

function materialButton(material, index) {
  return `
    <button type="button" data-material="${index}" aria-pressed="${index === 0 ? 'true' : 'false'}" style="--sample:${escapeHtml(material.color)}">
      <span>${escapeHtml(material.code)}</span><i></i><b>${escapeHtml(material.name)}</b><small>${escapeHtml(material.finish)}</small><em>↗</em>
    </button>`;
}

function collectionCard(collection) {
  const enabled = collection.status === 'published' && collection.configurator;
  const body = `
    <span class="collection-card__media"><img src="${escapeHtml(collection.hero)}" alt="" loading="lazy" decoding="async"><i></i></span>
    <span class="collection-card__number">${escapeHtml(collection.number)}</span>
    <span class="collection-card__body"><small>${escapeHtml(collection.statusLabel)}</small><strong>${escapeHtml(collection.name)}</strong><em>${escapeHtml(collection.subtitle)}</em><p>${escapeHtml(collection.description)}</p><b>${(collection.materials || []).map(escapeHtml).join(' · ')}</b></span>
    <span class="collection-card__action">${enabled ? 'Исследовать ↗' : 'Скоро'}</span>`;
  return enabled
    ? `<a class="collection-card" href="${escapeHtml(collection.configurator)}">${body}</a>`
    : `<article class="collection-card is-future">${body}</article>`;
}

function bindHomeInteractions() {
  const header = document.querySelector('#site-header');
  const menuButton = document.querySelector('.menu-toggle');
  const menu = document.querySelector('#mobile-menu');

  const closeMenu = () => {
    menu.hidden = true;
    menuButton.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
  };

  menuButton.addEventListener('click', () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    menuButton.setAttribute('aria-expanded', String(opening));
    document.body.classList.toggle('menu-open', opening);
  });
  menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !menu.hidden) closeMenu(); });

  let scrollFrame = 0;
  addEventListener('scroll', () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      header.classList.toggle('is-scrolled', scrollY > 24);
      scrollFrame = 0;
    });
  }, { passive: true });

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const heroControls = document.querySelector('.hero-scenes');
  const heroButtons = [...document.querySelectorAll('[data-hero]')];
  const heroImages = [...document.querySelectorAll('[data-hero-image]')];
  const autoplayButton = document.querySelector('[data-hero-autoplay]');
  const autoplayLabel = document.querySelector('[data-autoplay-label]');
  let activeHero = 0;
  let heroTimer = 0;
  let userPaused = false;
  let controlsPaused = false;

  const setHero = (requestedIndex) => {
    activeHero = (requestedIndex + heroImages.length) % heroImages.length;
    heroImages.forEach((image, index) => {
      const active = index === activeHero;
      image.classList.toggle('is-active', active);
      image.setAttribute('aria-hidden', String(!active));
    });
    heroButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === activeHero)));
  };

  const updateAutoplayControl = () => {
    const stopped = userPaused || controlsPaused || reducedMotion.matches || document.hidden;
    heroControls.classList.toggle('is-paused', stopped);
    autoplayButton.hidden = reducedMotion.matches;
    autoplayButton.setAttribute('aria-pressed', String(userPaused));
    autoplayButton.setAttribute('aria-label', userPaused ? 'Продолжить автоматическую смену интерьеров' : 'Приостановить автоматическую смену интерьеров');
    autoplayLabel.textContent = userPaused ? 'Продолжить' : 'Пауза';
  };

  const scheduleHero = () => {
    clearTimeout(heroTimer);
    updateAutoplayControl();
    if (userPaused || controlsPaused || reducedMotion.matches || document.hidden) return;
    heroTimer = setTimeout(() => {
      setHero(activeHero + 1);
      scheduleHero();
    }, 7000);
  };

  heroButtons.forEach((button) => button.addEventListener('click', () => {
    setHero(Number(button.dataset.hero));
    scheduleHero();
  }));
  autoplayButton.addEventListener('click', () => {
    userPaused = !userPaused;
    scheduleHero();
  });
  heroControls.addEventListener('pointerenter', () => { controlsPaused = true; scheduleHero(); });
  heroControls.addEventListener('pointerleave', () => { controlsPaused = false; scheduleHero(); });
  heroControls.addEventListener('focusin', () => { controlsPaused = true; scheduleHero(); });
  heroControls.addEventListener('focusout', (event) => {
    if (heroControls.contains(event.relatedTarget)) return;
    controlsPaused = false;
    scheduleHero();
  });
  document.addEventListener('visibilitychange', scheduleHero);
  reducedMotion.addEventListener('change', scheduleHero);
  scheduleHero();

  const materialImages = [...document.querySelectorAll('[data-material-image]')];
  document.querySelectorAll('[data-material]').forEach((button) => button.addEventListener('click', () => {
    const index = Number(button.dataset.material);
    const material = site.materials[index];
    document.querySelectorAll('[data-material]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    materialImages.forEach((image, imageIndex) => {
      const active = imageIndex === index;
      image.classList.toggle('is-active', active);
      image.setAttribute('aria-hidden', String(!active));
    });
    document.querySelector('#material-caption').textContent = material.caption || material.name;
    document.querySelector('#material-detail').innerHTML = `<p>${escapeHtml(material.description)}</p><span>${escapeHtml(material.finish)}</span>`;
    document.querySelector('#materials-lens').style.setProperty('--active-material', material.color);
  }));

  const revealItems = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealItems.forEach((item) => observer.observe(item));
  } else revealItems.forEach((item) => item.classList.add('is-visible'));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  }[character]));
}
