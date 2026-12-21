# Blog

The blog is static. Posts are Markdown files in `blog/posts/`. The build writes `blog/index.html` and one HTML file per slug.

## Add a post

1. Create `blog/posts/<slug>.md`.
2. Start the file with frontmatter:

```md
---
title: Título directo del texto
slug: titulo-directo-del-texto
date: 2026-12-19
summary: Una o dos frases con el contenido del texto.
language: es
cover: foto-portada.jpg
download:
  file: archivo.pdf
  subject: Asunto para filtrar el correo
  source: Asunto para filtrar el correo
  message: Texto que llega en el aviso de Web3Forms.
---

## Encabezado directo

Párrafo.
```

Required fields: `title`, `slug`, `date`, `summary`, `language`.

Optional fields:

- `cover`: image path, resolved through `mediaBaseUrl`.
- `coverAlt`: alternative text for the cover image.
- `download`: adds the Web3Forms email form used on the contact page. `file` is resolved through `mediaBaseUrl`. The form keeps the same access key and `botcheck` field as `contact.html`.

3. Build:

```sh
node scripts/build-blog.mjs
```

4. Commit the Markdown file and the generated HTML.

Vercel runs the same build from `vercel.json`, so a Markdown commit is enough for deploy. `outputDirectory` is `.` so Vercel serves the repository root after that build. The generated HTML is also committed so the pages exist if the site is served as plain files.

The index at `/blog` lists posts newest first. A post is served at `/blog/<slug>`.

## Media and downloads

Photos, PDFs, and other files stay in this repository for now. The current market review PDF remains at the site root:

`revision-mercado-osmosis-inversa-santiago-dic2026.pdf`

New files can also go in `media/`. In frontmatter and in Markdown, write the path as it sits in the repository, without a leading slash:

```md
cover: media/blog/santiago-agua/foto.jpg
download:
  file: revision-mercado-osmosis-inversa-santiago-dic2026.pdf
```

A Markdown image uses the same relative path. Add the caption in quotes after the path:

```md
![Texto alternativo](media/blog/santiago-agua/foto.jpg "Pie de foto y fuente.")
```

The build turns that line into a `<figure>` with a `<figcaption>`. A Markdown table written with `|` columns becomes a table inside a horizontally scrollable wrapper. A line that starts with `> ` becomes a highlighted note.

All of those paths are resolved in one place:

- `blog/config.json` field `mediaBaseUrl`
- environment variable `MEDIA_BASE_URL`, which overrides the config when the build runs

The `media/` prefix is part of the path. It is not removed.

An empty `mediaBaseUrl` serves the file from this site. `media/blog/santiago-agua/foto.jpg` becomes `/media/blog/santiago-agua/foto.jpg`. `revision-mercado-osmosis-inversa-santiago-dic2026.pdf` becomes `/revision-mercado-osmosis-inversa-santiago-dic2026.pdf`.

A non-empty `mediaBaseUrl` keeps the same relative path. `https://media.example.com/inventorloco` plus `media/blog/santiago-agua/foto.jpg` becomes `https://media.example.com/inventorloco/media/blog/santiago-agua/foto.jpg`.

## Move media to an external bucket

1. Upload the files to S3, Cloudflare R2, Google Cloud Storage, or a public Google Drive folder, keeping the same relative paths.
2. Set the public base URL in one of these two ways:
   - edit `mediaBaseUrl` in `blog/config.json`, for example `https://media.example.com/inventorloco`
   - or set `MEDIA_BASE_URL` in the Vercel environment and redeploy
3. Run `node scripts/build-blog.mjs` if you are checking the site locally.

Do not edit each post. The Markdown keeps the relative file path. Only the base URL changes.

Site pages such as `/contact` are not media paths. Write those links with a leading slash.
