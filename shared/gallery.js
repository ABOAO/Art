(() => {
  const workLink = document.querySelector('#featured-work');
  const actionLink = document.querySelector('#featured-action');
  const preview = workLink.querySelector('img');
  const name = document.querySelector('#featured-name');
  const englishName = document.querySelector('#featured-english');
  const position = document.querySelector('#featured-position');
  const controls = document.querySelector('[data-feature-controls]');
  const slides = [
    {
      href: workLink.getAttribute('href'),
      name: name.textContent,
      english: englishName.textContent,
      src: preview.getAttribute('src'),
      srcset: preview.getAttribute('srcset'),
      width: Number(preview.getAttribute('width')),
      height: Number(preview.getAttribute('height')),
      alt: preview.alt
    },
    {
      href: 'Karesansui/',
      name: '枯山水',
      english: 'Karesansui',
      src: 'shared/previews/Karesansui.jpg',
      srcset: 'shared/previews/compact/Karesansui.webp 480w, shared/previews/Karesansui.jpg 1125w',
      width: 1125,
      height: 700,
      alt: '石牆內的紅楓映著秋光，細密的砂紋繞過青苔和庭石。'
    },
    {
      href: 'Universe/',
      name: '宇宙',
      english: 'Universe',
      src: 'shared/previews/Universe.jpg',
      srcset: 'shared/previews/compact/Universe.webp 480w, shared/previews/Universe.jpg 1125w',
      width: 1125,
      height: 700,
      alt: '從太空望向地球，藍色大氣的光暈沿著弧形地平線延展。'
    }
  ];
  let current = 0;

  function stepFeaturedWork(step) {
    current = (current + step + slides.length) % slides.length;
    const slide = slides[current];
    workLink.href = slide.href;
    actionLink.href = slide.href;
    const label = '進入作品《' + slide.name + '》';
    workLink.setAttribute('aria-label', label);
    actionLink.setAttribute('aria-label', label);
    preview.alt = slide.alt;
    preview.width = slide.width;
    preview.height = slide.height;
    preview.srcset = slide.srcset;
    preview.src = slide.src;
    englishName.textContent = slide.english;
    name.textContent = slide.name;
    position.textContent = String(current + 1).padStart(2, '0');
  }

  for (const button of controls.querySelectorAll('[data-feature-step]')) {
    button.addEventListener('click', () => stepFeaturedWork(Number(button.dataset.featureStep)));
  }
  controls.hidden = false;

  const filters = document.querySelector('[data-filters]');
  const buttons = filters.querySelectorAll('[data-filter]');
  const cards = document.querySelectorAll('.art-card[data-category]');
  const count = document.querySelector('#collection-count');

  function filterCollection(category) {
    let matches = 0;
    for (const card of cards) {
      card.hidden = category !== 'all' && category !== card.dataset.category;
      if (!card.hidden) matches++;
    }
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === category));
    }
    count.textContent = matches + ' 件作品';
  }

  for (const button of buttons) {
    button.addEventListener('click', () => filterCollection(button.dataset.filter));
  }
  filterCollection('all');
  filters.hidden = false;
})();
