# Llucgaux Portfolio

Static portfolio built with React and Vite. Project content is stored locally
under `public/projects`, so the site does not need a backend or runtime API.

## Adding & editing projects

Projects are auto-discovered at build time from `public/projects/<slug>/project.json`
and sorted by `display_order` (no manual `index.json` needed).

You can manage projects visually via the built-in admin panel at `/#/admin`:
- **Online (GitHub Pages):** Open `/#/admin`, click **GitHub Settings**, and connect a Fine-Grained Personal Access Token scoped to this repository with **Contents: Read and write**. Every save creates a commit and triggers the GitHub Pages deploy automatically.
- **Local (`npm run dev`):** When running locally with Node, `/#/admin` automatically switches to local disk mode and writes changes straight to `public/projects/`.

## Development

```bash
npm install
npm run dev
```

## Static export

```bash
npm run build
```

The deployable site is written to `dist/`. Open `dist/index.html` directly or
upload the complete `dist/` folder to a static host. The build embeds the
application code, styles and project data in the HTML while keeping media beside
it.

## GitHub Pages

The repository includes `.github/workflows/deploy-pages.yml`. Set the Pages
source to **GitHub Actions** in the repository settings. Every push to `main`
or `master` builds and publishes `dist/` automatically.
