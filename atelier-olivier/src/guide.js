// Le guide de l'atelier : mode d'emploi illustré, intégré à l'interface.
// Sommaire, chapitres découpés en articles, et recherche par le sens (guide-search.js).
// Les vidéos (src/assets/guide/*.webm) sont enregistrées dans l'atelier lui-même par
// scripts/record-guide.mjs ; les pictogrammes de souris et de clavier sont dessinés ici.
import { CHAPTERS } from './guide-content.js';
import { search, excerpt, setNeighbours } from './guide-search.js';

export { CHAPTERS };

const EXAMPLES = ['photo trop sombre', 'enlever les bords', 'envoyer par e-mail', 'colorier une vieille photo', 'peindre sans déborder', 'revenir en arrière'];

// ---------------------------------------------------------------------------
// Pictogrammes animés : une souris et des touches qui montrent le geste.
// ---------------------------------------------------------------------------
function mouse(kind) {
  return `<svg class="g-mouse" viewBox="0 0 44 64" aria-hidden="true">
    <rect class="g-body" x="5" y="3" width="34" height="58" rx="17"/>
    <path class="g-left" d="M22 4C12.600 4 6 10.600 6 20v6h16z"/>
    <path class="g-right" d="M22 4c9.400 0 16 6.600 16 16v6H22z"/>
    <path class="g-line" d="M22 4v22M6 26h32"/>
    <rect class="g-wheel" x="19.500" y="10" width="5" height="11" rx="2.500"/>
  </svg>${kind === 'wheel' ? '<span class="g-arrows"><i></i><i></i></span>' : ''}`;
}

export function gesture(kind) {
  if (!kind) return '';
  if (kind === 'space-drag') {
    return `<span class="gesture g-space-drag" aria-hidden="true"><span class="g-key wide">Espace</span>${mouse('left-drag')}</span>`;
  }
  return `<span class="gesture g-${kind}" aria-hidden="true">${mouse(kind)}</span>`;
}

function keycaps(groups) {
  return `<span class="gesture g-keys" aria-hidden="true">${groups.map((group) => `<span class="g-combo">${group.map((key) => `<span class="g-key">${key}</span>`).join('')}</span>`).join('')}</span>`;
}

// ---------------------------------------------------------------------------
// Rendu des articles
// ---------------------------------------------------------------------------
function renderVideo(video) {
  return `<figure class="guide-video" data-file="${video.file}">
    <div class="guide-screen">
      <video src="assets/guide/${video.file}.webm" poster="assets/guide/${video.file}.jpg" muted loop playsinline preload="metadata"></video>
      <button class="guide-play" type="button" aria-label="Lecture / pause"><svg viewBox="0 0 24 24"><path class="i-play" d="M8 5v14l11-7z"/><path class="i-pause" d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg></button>
      <div class="guide-progress"><span></span></div>
    </div>
    <figcaption>${video.caption}</figcaption>
  </figure>`;
}

function renderArticle(article) {
  const parts = [`<h3>${article.title}</h3>`];
  if (article.video) parts.push(renderVideo(article.video));
  if (article.text) parts.push(`<p class="guide-text">${article.text}</p>`);
  if (article.steps) parts.push(`<ol class="guide-steps">${article.steps.map((item) => `<li>${item}</li>`).join('')}</ol>`);
  if (article.table) parts.push(`<dl class="guide-table">${article.table.map(([term, text]) => `<div><dt>${term}</dt><dd>${text}</dd></div>`).join('')}</dl>`);
  if (article.tips) {
    parts.push(
      `<div class="guide-tips${article.tips.length === 1 ? ' single' : ''}">${article.tips
        .map((tip) => `<div class="guide-tip">${tip.gesture ? gesture(tip.gesture) : keycaps(tip.keys)}<div><h4>${tip.title}</h4><p>${tip.text}</p></div></div>`)
        .join('')}</div>`,
    );
  }
  if (article.keys) {
    parts.push(
      `<div class="guide-keys">${article.keys
        .map(([what, label, text]) => `<div class="guide-key-row"><span class="guide-key-what">${what.gesture ? gesture(what.gesture) : keycaps([what.keys])}${label ? `<em>${label}</em>` : ''}</span><span>${text}</span></div>`)
        .join('')}</div>`,
    );
  }
  if (article.note) parts.push(`<p class="guide-note">${article.note}</p>`);
  return `<section class="guide-article" id="article-${article.id}">${parts.join('')}</section>`;
}

/** Met en place le guide dans la page et renvoie { open(cible), close(), isOpen() }. */
export function setupGuide() {
  const dialog = document.querySelector('#guide-dialog');
  const nav = document.querySelector('#guide-chapters');
  const content = document.querySelector('#guide-content');
  const input = document.querySelector('#guide-search');
  let current = 'sommaire';

  const home = document.createElement('button');
  home.type = 'button';
  home.className = 'guide-chapter home';
  home.dataset.chapter = 'sommaire';
  home.innerHTML = '<span class="guide-number"><svg viewBox="0 0 24 24"><path d="M5 6h14M5 12h14M5 18h9"/></svg></span><span>Sommaire</span>';
  home.addEventListener('click', () => showContents());
  nav.append(home);
  CHAPTERS.forEach((chapter, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-chapter';
    button.dataset.chapter = chapter.id;
    button.innerHTML = `<span class="guide-number">${index + 1}</span><span>${chapter.title}</span>`;
    button.addEventListener('click', () => showChapter(chapter.id));
    nav.append(button);
  });

  // Les mots voisins (400 Ko) ne sont chargés qu'à la première ouverture du guide.
  let neighboursRequested = false;
  function loadNeighbours() {
    if (neighboursRequested) return;
    neighboursRequested = true;
    import('./guide-voisins.json')
      .then((module) => {
        setNeighbours(module.default || module);
        if (current === 'recherche') showResults(input.value);
      })
      .catch(() => {});
  }

  function wireVideo(figure) {
    const video = figure.querySelector('video');
    const bar = figure.querySelector('.guide-progress span');
    const toggle = () => (video.paused ? video.play().catch(() => {}) : video.pause());
    figure.querySelector('.guide-screen').addEventListener('click', toggle);
    video.addEventListener('timeupdate', () => {
      if (video.duration) bar.style.width = `${(video.currentTime / video.duration) * 100}%`;
    });
    for (const type of ['play', 'pause']) video.addEventListener(type, () => figure.classList.toggle('paused', video.paused));
    video.addEventListener('error', () => figure.classList.add('missing'));
    figure.classList.add('paused');
  }

  // Une vidéo ne joue que lorsqu'elle est visible : on n'en lit jamais deux à la fois.
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target.querySelector('video');
        if (entry.isIntersecting && entry.intersectionRatio > 0.6) {
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) video.play().catch(() => {});
        } else {
          video.pause();
        }
      }
    },
    { root: content, threshold: [0, 0.6, 1] },
  );

  function mark(id) {
    current = id;
    nav.querySelectorAll('.guide-chapter').forEach((button) => button.classList.toggle('active', button.dataset.chapter === id));
  }

  function render(html) {
    observer.disconnect();
    content.innerHTML = html;
    content.scrollTop = 0;
    content.querySelectorAll('.guide-video').forEach((figure) => {
      wireVideo(figure);
      observer.observe(figure);
    });
    content.querySelectorAll('[data-go]').forEach((link) => {
      link.addEventListener('click', () => {
        const [chapter, article] = link.dataset.go.split('/');
        showChapter(chapter, article);
      });
    });
    content.querySelectorAll('[data-query]').forEach((chip) => {
      chip.addEventListener('click', () => {
        input.value = chip.dataset.query;
        showResults(input.value);
        input.focus();
      });
    });
  }

  /** Page d'accueil du guide : tous les chapitres et tous leurs articles. */
  function showContents() {
    mark('sommaire');
    const total = CHAPTERS.reduce((sum, chapter) => sum + chapter.articles.length, 0);
    render(`<header class="guide-head"><p class="guide-kicker">${CHAPTERS.length} chapitres · ${total} articles</p><h2>Sommaire</h2>
        <p class="guide-lead">Cliquez sur un sujet, ou posez votre question dans la recherche, avec vos mots.</p>
        <div class="guide-examples"><span>Par exemple :</span>${EXAMPLES.map((example) => `<button class="chip" type="button" data-query="${example}">${example}</button>`).join('')}</div>
      </header>
      <div class="guide-contents">${CHAPTERS.map(
        (chapter, index) => `<section class="guide-toc">
          <button class="guide-toc-title" type="button" data-go="${chapter.id}"><span class="guide-number">${index + 1}</span><span>${chapter.title}</span></button>
          <p>${chapter.lead}</p>
          <ul>${chapter.articles.map((article) => `<li><button class="guide-toc-link" type="button" data-go="${chapter.id}/${article.id}">${article.title}${article.video ? '<span class="guide-toc-video" title="Avec une vidéo">▶</span>' : ''}</button></li>`).join('')}</ul>
        </section>`,
      ).join('')}</div>`);
  }

  function showChapter(id, articleId) {
    const index = Math.max(0, CHAPTERS.findIndex((chapter) => chapter.id === id));
    const chapter = CHAPTERS[index];
    mark(chapter.id);
    const next = CHAPTERS[index + 1];
    render(`<header class="guide-head"><p class="guide-kicker">Chapitre ${index + 1} sur ${CHAPTERS.length}</p><h2>${chapter.title}</h2><p class="guide-lead">${chapter.lead}</p>
        ${chapter.articles.length > 2 ? `<nav class="guide-inpage" aria-label="Dans ce chapitre">${chapter.articles.map((article) => `<button class="chip" type="button" data-anchor="article-${article.id}">${article.title}</button>`).join('')}</nav>` : ''}
      </header>
      ${chapter.articles.map(renderArticle).join('')}
      <footer class="guide-foot"><button class="ghost" type="button" data-go-home>← Sommaire</button>${next ? `<button class="ghost" type="button" data-go="${next.id}">Chapitre suivant : ${next.title} →</button>` : ''}</footer>`);
    content.querySelector('[data-go-home]').addEventListener('click', showContents);
    const reveal = (anchor, flash) => {
      const target = content.querySelector(`#${anchor}`);
      if (!target) return;
      content.scrollTop = Math.max(0, target.offsetTop - 18);
      if (flash) {
        target.classList.add('found');
        setTimeout(() => target.classList.remove('found'), 2200);
      }
    };
    content.querySelectorAll('[data-anchor]').forEach((chip) => chip.addEventListener('click', () => reveal(chip.dataset.anchor, true)));
    if (articleId) reveal(`article-${articleId}`, true);
  }

  function showResults(query) {
    const text = query.trim();
    if (!text) {
      showContents();
      return;
    }
    mark('recherche');
    const results = search(text);
    const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    if (!results.length) {
      render(`<header class="guide-head"><p class="guide-kicker">Recherche</p><h2>Aucun article pour « ${safe} »</h2>
        <p class="guide-lead">Essayez d’autres mots, plus simples, ou parcourez le sommaire.</p>
        <div class="guide-examples"><span>Par exemple :</span>${EXAMPLES.map((example) => `<button class="chip" type="button" data-query="${example}">${example}</button>`).join('')}</div>
        </header><footer class="guide-foot"><button class="ghost" type="button" data-go-home>← Sommaire</button></footer>`);
      content.querySelector('[data-go-home]').addEventListener('click', () => {
        input.value = '';
        showContents();
      });
      return;
    }
    render(`<header class="guide-head"><p class="guide-kicker">Recherche · ${results.length} article${results.length > 1 ? 's' : ''}</p><h2>« ${safe} »</h2></header>
      <ol class="guide-results">${results
        .map(
          (result, i) => `<li><button class="guide-result${i === 0 ? ' best' : ''}" type="button" data-go="${result.chapter.id}/${result.article.id}">
            <span class="guide-result-chapter">${result.chapter.title}${result.article.video ? ' · avec vidéo' : ''}</span>
            <strong>${result.article.title}</strong>
            <span class="guide-result-text">${excerpt(result)}</span>
          </button></li>`,
        )
        .join('')}</ol>`);
  }

  let timer = 0;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => showResults(input.value), 140);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      clearTimeout(timer);
      showResults(input.value);
      const first = content.querySelector('.guide-result');
      if (first) first.click();
    } else if (event.key === 'Escape' && input.value) {
      event.preventDefault();
      event.stopPropagation();
      input.value = '';
      showContents();
    } else if (event.key === 'ArrowDown') {
      const first = content.querySelector('.guide-result');
      if (first) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  dialog.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      input.focus();
      input.select();
    }
  });

  dialog.addEventListener('close', () => {
    observer.disconnect();
    content.innerHTML = '';
  });
  document.querySelector('#guide-close').addEventListener('click', () => dialog.close());

  return {
    /** cible : rien (sommaire), un chapitre, un onglet de l'atelier, « chapitre/article », ou { query }. */
    open(target) {
      loadNeighbours();
      if (target && typeof target === 'object' && target.query !== undefined) {
        input.value = target.query;
        showResults(target.query);
      } else {
        input.value = '';
        const [id, article] = String(target || '').split('/');
        const chapter = CHAPTERS.find((entry) => entry.tab === id) || CHAPTERS.find((entry) => entry.id === id);
        if (chapter) showChapter(chapter.id, article);
        else showContents();
      }
      if (!dialog.open) dialog.showModal();
      (current === 'sommaire' ? input : content).focus({ preventScroll: true });
    },
    close: () => dialog.open && dialog.close(),
    isOpen: () => dialog.open,
    search,
  };
}
