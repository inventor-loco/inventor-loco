// Build the static blog from Markdown posts.
// Media URLs resolve through blog/config.json mediaBaseUrl, overridden by MEDIA_BASE_URL.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const postsDir = path.join(root, 'blog', 'posts');
const config = JSON.parse(fs.readFileSync(path.join(root, 'blog', 'config.json'), 'utf8'));
const mediaBaseUrl = String(process.env.MEDIA_BASE_URL || config.mediaBaseUrl || '').replace(/\/+$/, '');
const siteUrl = String(config.siteUrl || 'https://vmatus.com').replace(/\/+$/, '');

const MEDIA_EXT = /\.(pdf|png|jpe?g|webp|gif|svg|mp4|webm)$/i;

export function resolveMediaUrl(file, base = mediaBaseUrl) {
  if (!file) return '';
  if (/^https?:\/\//i.test(file)) return file;
  const clean = String(file).replace(/^\/+/, '');
  const prefix = String(base || '').replace(/\/+$/, '');
  return prefix ? `${prefix}/${clean}` : `/${clean}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function unquote(value) {
  const text = value.trim();
  if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) {
    return text.slice(1, -1);
  }
  return text;
}

function parseFrontmatter(raw, filename) {
  if (!raw.startsWith('---\n')) throw new Error(`${filename}: missing frontmatter`);
  const end = raw.indexOf('\n---\n', 4);
  if (end < 0) throw new Error(`${filename}: unterminated frontmatter`);
  const data = {};
  let nest = null;
  for (const line of raw.slice(4, end).split('\n')) {
    if (!line.trim()) continue;
    const nested = line.match(/^ {2}([A-Za-z0-9_]+):\s*(.*)$/);
    if (nested) {
      if (!nest || typeof data[nest] !== 'object') throw new Error(`${filename}: nested key without parent`);
      data[nest][nested[1]] = unquote(nested[2]);
      continue;
    }
    const match = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!match) throw new Error(`${filename}: bad frontmatter line: ${line}`);
    if (match[2] === '') {
      data[match[1]] = {};
      nest = match[1];
    } else {
      data[match[1]] = unquote(match[2]);
      nest = null;
    }
  }
  return { data, body: raw.slice(end + 5) };
}

function resolveHref(href) {
  if (/^(https?:|mailto:|#|\/)/i.test(href)) return href;
  if (MEDIA_EXT.test(href.split('?')[0])) return resolveMediaUrl(href);
  return href;
}

function inline(text) {
  let html = escapeHtml(text);
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, href) => {
    return `<img src="${escapeHtml(resolveHref(href))}" alt="${alt}">`;
  });
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    return `<a href="${escapeHtml(resolveHref(href))}">${label}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  return html;
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line) {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function tableAlign(cell) {
  const right = cell.endsWith(':');
  const left = cell.startsWith(':');
  if (right && left) return 'center';
  if (right) return 'right';
  return 'left';
}

function renderTable(rows) {
  const aligns = splitTableRow(rows[1]).map(tableAlign);
  const head = splitTableRow(rows[0]).map((cell, index) => {
    const align = aligns[index] || 'left';
    return `<th style="text-align:${align}">${inline(cell)}</th>`;
  }).join('');
  const body = rows.slice(2).map((row) => {
    const cells = splitTableRow(row).map((cell, index) => {
      const align = aligns[index] || 'left';
      return `<td style="text-align:${align}">${inline(cell)}</td>`;
    }).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderFigure(alt, href, caption) {
  const src = escapeHtml(resolveHref(href));
  const captionHtml = caption ? `<figcaption>${inline(caption)}</figcaption>` : '';
  return `<figure><img src="${src}" alt="${escapeHtml(alt)}">${captionHtml}</figure>`;
}

function slugifyHeading(text) {
  const slug = String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'seccion';
}

function uniqueHeadingId(text, usedIds) {
  const base = slugifyHeading(text);
  let id = base;
  let n = 2;
  while (usedIds.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  usedIds.add(id);
  return id;
}

function renderMarkdown(markdown) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = null;
  const usedIds = new Set();

  function flushPara() {
    if (!para.length) return;
    out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  }
  function flushList() {
    if (!list) return;
    out.push(`<ul>${list.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`);
    list = null;
  }
  function flushAll() {
    flushPara();
    flushList();
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) {
      flushAll();
      continue;
    }
    const highlight = line.match(/^>\s+(.+)$/);
    if (highlight) {
      flushAll();
      out.push(`<aside class="post-highlight">${inline(highlight[1])}</aside>`);
      continue;
    }
    const heading = line.match(/^(#{2,3})\s+(.+)$/);
    if (heading) {
      flushAll();
      const level = heading[1].length;
      const id = uniqueHeadingId(heading[2], usedIds);
      out.push(`<h${level} id="${escapeHtml(id)}">${inline(heading[2])}</h${level}>`);
      continue;
    }
    const figure = line.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (figure) {
      flushAll();
      out.push(renderFigure(figure[1], figure[2], figure[3] || ''));
      continue;
    }
    if (line.trim().startsWith('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      flushAll();
      const rows = [line, lines[i + 1]];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i]);
        i += 1;
      }
      i -= 1;
      out.push(renderTable(rows));
      continue;
    }
    const item = line.match(/^[-*]\s+(.+)$/);
    if (item) {
      flushPara();
      if (!list) list = [];
      list.push(item[1]);
      continue;
    }
    flushList();
    para.push(line.trim());
  }
  flushAll();
  return out.join('\n');
}

function accessKey() {
  const contact = fs.readFileSync(path.join(root, 'contact.html'), 'utf8');
  const match = contact.match(/name="access_key" value="([^"]+)"/);
  if (!match) throw new Error('contact.html is missing the Web3Forms access key');
  return match[1];
}

function chrome(activeBlog) {
  const blogClass = activeBlog ? ' class="active"' : '';
  return `<nav>
  <div class="nav-inner">
    <a href="/" class="brand">
      <svg class="brand-mark" aria-hidden="true" viewBox="0 0 180 180"><g fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="square" stroke-linejoin="miter"><path d="M 22 38 L 50 138 L 78 38"/><path d="M 88 138 L 88 38 L 110 82 L 132 38 L 132 138"/><path d="M 150 72 L 150 138"/></g><circle fill="currentColor" cx="150" cy="42" r="9"/></svg>
      <div class="brand-text">
        <strong>Vicente Matus, PhD</strong>
        <span>IDeTIC · ULPGC</span>
      </div>
    </a>
    <div class="nav-links">
      <a href="/" data-es="Inicio">Home</a>
      <a href="/cv.html">CV</a>
      <a href="/publications.html" data-es="Publicaciones">Publications</a>
      <a href="/courses.html" data-es="Cursos">Courses</a>
      <a href="/donate.html" data-es="Donar">Donate</a>
      <a href="/blog"${blogClass}>Blog</a>
    </div>
    <a href="/contact" class="nav-cta" data-es="Contacto">Contact</a>
    <div class="lang-toggle" role="group" aria-label="Language / Idioma">
      <button type="button" class="lang-btn" data-lang-btn="en" aria-pressed="true" onclick="setSiteLang('en')" title="English">
        <svg viewBox="0 0 60 30" aria-hidden="true"><clipPath id="ukc"><rect width="60" height="30"/></clipPath><g clip-path="url(#ukc)"><rect width="60" height="30" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#ukc)" stroke="#C8102E" stroke-width="4"/><path d="M30,0 V30M0,15 H60" stroke="#fff" stroke-width="10"/><path d="M30,0 V30M0,15 H60" stroke="#C8102E" stroke-width="6"/></g></svg>
        EN
      </button>
      <button type="button" class="lang-btn" data-lang-btn="es" aria-pressed="false" onclick="setSiteLang('es')" title="Español">
        <svg viewBox="0 0 60 40" aria-hidden="true"><rect width="60" height="40" fill="#AA151B"/><rect y="10" width="60" height="20" fill="#F1BF00"/></svg>
        ES
      </button>
    </div>
    <button class="nav-hamburger" aria-label="Toggle navigation" onclick="document.getElementById('mobile-nav').classList.toggle('open')">
      <span></span><span></span><span></span>
    </button>
  </div>
  <div class="mobile-nav" id="mobile-nav">
    <a href="/" data-es="Inicio">Home</a>
    <a href="/cv.html">CV</a>
    <a href="/publications.html" data-es="Publicaciones">Publications</a>
    <a href="/courses.html" data-es="Cursos">Courses</a>
    <a href="/donate.html" data-es="Donar">Donate</a>
    <a href="/blog"${blogClass}>Blog</a>
    <a href="/contact" class="mobile-nav-cta" data-es="Contacto">Contact</a>
  </div>
</nav>`;
}

function footer() {
  return `<footer>
  <div class="footer-inner">
    <span class="footer-name">Vicente Matus, PhD</span>
    <span data-es="IDeTIC · ULPGC · Las Palmas de Gran Canaria, España">IDeTIC · ULPGC · Las Palmas de Gran Canaria, Spain</span>
    <div class="footer-links">
      <a href="/blog">Blog</a>
      <a href="/contact"><span data-es="Contacto">Contact</span></a>
    </div>
    <span class="footer-copy" data-es="&copy; Vicente Matus, IDeTIC-ULPGC, España">&copy; Vicente Matus, IDeTIC-ULPGC, Spain</span>
  </div>
</footer>`;
}

function pageShell({ lang, title, description, canonical, body }) {
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="icon" href="/mark.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <meta name="theme-color" content="#0d0d0d">
  <link rel="stylesheet" href="/styles/icons.css" />
  <link rel="stylesheet" href="/styles/main-pages.css" />
  <link rel="stylesheet" href="/styles/blog.css" />
</head>
<body>
${chrome(true)}
${body}
${footer()}
<script>window.BLOG_MEDIA_BASE = ${JSON.stringify(mediaBaseUrl)};</script>
<script src="/scripts/site-lang.js"></script>
<script src="/scripts/blog-download.js"></script>
<script src="/scripts/share.js"></script>
</body>
</html>
`;
}

function pdfIcon() {
  return `<svg class="pdf-icon" viewBox="0 0 32 40" aria-hidden="true" focusable="false"><path fill="#dc2626" d="M4 0h16l8 8v32H4V0z"/><path fill="#b91c1c" d="M20 0v8h8z"/><rect x="7" y="22" width="18" height="10" rx="1.5" fill="#fff"/><text x="16" y="29.4" text-anchor="middle" font-family="Arial, Liberation Sans, sans-serif" font-size="7.2" font-weight="700" fill="#dc2626">PDF</text></svg>`;
}

function downloadBlock(download, key, slot) {
  const file = download.file;
  const filename = file.split('/').pop();
  const href = resolveMediaUrl(file);
  const topClass = slot === 'top' ? ' download-card-top' : '';
  return `<div class="card download-card${topClass}" data-ro-download-card="${escapeHtml(slot)}">
  <form class="form-grid download-form" data-ro-download-form="${escapeHtml(slot)}" novalidate>
    <div class="pdf-cta">
      ${pdfIcon()}
      <div>
        <div class="section-kicker">PDF</div>
        <h2>Estudio en PDF</h2>
        <p class="section-sub">Si quieres obtener la comparativa de precios de filtros de RO e instaladores ingresa tu email.</p>
      </div>
    </div>
    <input type="hidden" name="access_key" value="${escapeHtml(key)}">
    <input type="hidden" name="subject" value="${escapeHtml(download.subject || '')}">
    <input type="hidden" name="source" value="${escapeHtml(download.source || download.subject || '')}">
    <input type="hidden" name="message" value="${escapeHtml(download.message || 'Solicitud de descarga.')}">
    <input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none">
    <div class="frow-2">
      <label>
        <span>Nombre</span>
        <input type="text" name="name" id="name-${escapeHtml(slot)}" autocomplete="name" maxlength="120" />
      </label>
      <label>
        <span>Correo electrónico</span>
        <input type="email" name="email" id="email-${escapeHtml(slot)}" autocomplete="email" inputmode="email" maxlength="254" placeholder="correo@ejemplo.com" required />
      </label>
    </div>
    <label class="consent">
      <input type="checkbox" name="consentimiento" id="consentimiento-${escapeHtml(slot)}" value="Acepto recibir comunicaciones comerciales y novedades por correo electrónico." required aria-describedby="consent-note-${escapeHtml(slot)}" />
      <span>Acepto recibir comunicaciones comerciales y novedades por correo electrónico.</span>
    </label>
    <p id="consent-note-${escapeHtml(slot)}" class="muted consent-note">Podemos darnos de baja en cualquier momento respondiendo a cualquiera de estos correos.</p>
    <div class="row-actions">
      <button type="submit" class="btn submit-btn">${pdfIcon()}<span>Descargar estudio en PDF</span></button>
      <span class="form-status" role="status" aria-live="polite"></span>
    </div>
  </form>
  <div class="download-ready" hidden>
    <h2>El PDF está listo para descargar</h2>
    <p>Si la descarga no empieza sola, podemos usar el botón.</p>
    <div class="row-actions">
      <a class="btn pdf-link" href="${escapeHtml(href)}" data-media-file="${escapeHtml(file)}" download="${escapeHtml(filename)}">${pdfIcon()}<span>Descargar estudio en PDF</span></a>
    </div>
    <p>Si compramos un sistema de ósmosis inversa, podemos compartir el modelo, el precio pagado y cómo fue la instalación o la mantención desde la <a href="/contact">página de contacto</a>.</p>
  </div>
  <noscript>
    <p class="note">Para descargar el PDF hace falta JavaScript activado en el navegador.</p>
  </noscript>
</div>`;
}

function formatDate(iso, lang) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-CL' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  }).format(date);
}

function loadPosts() {
  const files = fs.readdirSync(postsDir).filter((name) => name.endsWith('.md')).sort();
  const posts = files.map((filename) => {
    const raw = fs.readFileSync(path.join(postsDir, filename), 'utf8');
    if (raw.includes('\u2014')) throw new Error(`${filename}: em dash is not allowed`);
    const { data, body } = parseFrontmatter(raw, filename);
    for (const key of ['title', 'slug', 'date', 'summary', 'language']) {
      if (!data[key]) throw new Error(`${filename}: missing ${key}`);
    }
    if (body.includes('\u2014') || String(data.title).includes('\u2014') || String(data.summary).includes('\u2014')) {
      throw new Error(`${filename}: em dash is not allowed`);
    }
    return { filename, data, body, html: renderMarkdown(body) };
  });
  posts.sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));
  return posts;
}

function writeIndex(posts) {
  const items = posts.map((post) => {
    const href = `/blog/${post.data.slug}`;
    return `<article class="blog-item">
      <div class="blog-date">${escapeHtml(formatDate(post.data.date, post.data.language))}</div>
      <h2><a href="${escapeHtml(href)}">${escapeHtml(post.data.title)}</a></h2>
      <p>${escapeHtml(post.data.summary)}</p>
    </article>`;
  }).join('\n');

  const html = pageShell({
    lang: 'es',
    title: 'Blog oficial de Vicente Matus',
    description: 'Blog oficial de Vicente Matus',
    canonical: `${siteUrl}/blog`,
    body: `<main>
  <div class="wrap">
    <section class="shell hero compact">
      <h1>Blog oficial de Vicente Matus</h1>
    </section>
    <section class="shell section">
      <div class="blog-list">
        ${items || '<p class="muted">Todavía no hay notas publicadas.</p>'}
      </div>
    </section>
  </div>
</main>`
  });
  fs.writeFileSync(path.join(root, 'blog', 'index.html'), html);
}

function writePost(post, key) {
  const cover = post.data.cover
    ? `<img class="post-cover" src="${escapeHtml(resolveMediaUrl(post.data.cover))}" alt="${escapeHtml(post.data.coverAlt || post.data.title || '')}">`
    : '';
  const downloadTop = post.data.download && post.data.download.file
    ? downloadBlock(post.data.download, key, 'top')
    : '';
  const downloadBottom = post.data.download && post.data.download.file
    ? downloadBlock(post.data.download, key, 'bottom')
    : '';
  const canonical = `${siteUrl}/blog/${post.data.slug}`;
  const shareBtn = `<button type="button" class="share-btn" data-share-btn data-share-url="${escapeHtml(canonical)}" data-share-title="${escapeHtml(post.data.title)}" aria-label="Share">
        <svg viewBox="0 0 24 24" aria-hidden="true" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter"><path d="M4 12v8h16v-8M12 3v13M7 8l5-5 5 5"/></svg>
        <span data-share-label data-es="Compartir">Share</span>
      </button>`;
  const html = pageShell({
    lang: post.data.language,
    title: `Vicente Matus, PhD | ${post.data.title}`,
    description: post.data.summary,
    canonical,
    body: `<main>
  <div class="wrap">
    <article class="shell section">
      <div class="post-meta-row">
        <p class="post-meta">${escapeHtml(formatDate(post.data.date, post.data.language))}</p>
        ${shareBtn}
      </div>
      <h1>${escapeHtml(post.data.title)}</h1>
      <p class="lead">${escapeHtml(post.data.summary)}</p>
      ${cover}
      ${downloadTop}
      <div class="post-body">
${post.html}
      </div>
      ${downloadBottom}
    </article>
  </div>
</main>`
  });
  fs.writeFileSync(path.join(root, 'blog', `${post.data.slug}.html`), html);
}

const posts = loadPosts();
const key = accessKey();
fs.mkdirSync(path.join(root, 'blog'), { recursive: true });
writeIndex(posts);
for (const post of posts) writePost(post, key);
console.log(`Built ${posts.length} post(s). mediaBaseUrl=${mediaBaseUrl || '(site root)'}`);
