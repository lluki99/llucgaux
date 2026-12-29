import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

const VIRTUAL_PROJECT_DATA_ID = 'virtual:static-project-data'
const RESOLVED_VIRTUAL_PROJECT_DATA_ID = '\0virtual:static-project-data'

function getSortOrder(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : Number.MAX_SAFE_INTEGER
}

function loadProjectsFromDisk(projectsDir) {
  if (!fs.existsSync(projectsDir)) {
    return { catalog: [], projects: {}, files: [] }
  }

  const entries = fs.readdirSync(projectsDir, { withFileTypes: true })
  const loaded = []
  const files = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const slug = entry.name
    const projectJsonPath = path.join(projectsDir, slug, 'project.json')
    if (!fs.existsSync(projectJsonPath)) continue

    const raw = JSON.parse(fs.readFileSync(projectJsonPath, 'utf8'))
    const project = { ...raw, slug }
    loaded.push(project)
    files.push(projectJsonPath)
  }

  loaded.sort((a, b) => {
    const orderDiff = getSortOrder(a.display_order) - getSortOrder(b.display_order)
    if (orderDiff !== 0) return orderDiff
    const yearDiff = (Number(b.year) || 0) - (Number(a.year) || 0)
    if (yearDiff !== 0) return yearDiff
    return String(a.title || a.slug).localeCompare(String(b.title || b.slug))
  })

  const catalog = loaded.map(({ slug, display_order, is_published }) => ({
    slug,
    display_order,
    is_published,
  }))
  const projects = Object.fromEntries(loaded.map((project) => [project.slug, project]))

  return { catalog, projects, files }
}

function isValidSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
}

function isValidMediaRelPath(relPath) {
  return (
    typeof relPath === 'string' &&
    relPath.startsWith('media/') &&
    !relPath.includes('..') &&
    !relPath.includes('\\') &&
    !path.isAbsolute(relPath)
  )
}

function readJsonBody(req, maxBytes = 65 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new Error('Request payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

const projectDataPlugin = {
  name: 'static-project-data',
  resolveId(id) {
    if (id === VIRTUAL_PROJECT_DATA_ID) return RESOLVED_VIRTUAL_PROJECT_DATA_ID
  },
  load(id) {
    if (id !== RESOLVED_VIRTUAL_PROJECT_DATA_ID) return

    const projectsDir = fileURLToPath(new URL('./public/projects', import.meta.url))
    const { catalog, projects, files } = loadProjectsFromDisk(projectsDir)
    for (const file of files) this.addWatchFile(file)

    return `export const catalog = ${JSON.stringify(catalog)};\nexport const projects = ${JSON.stringify(projects)};`
  },
  configureServer(server) {
    const projectsDir = fileURLToPath(new URL('./public/projects', import.meta.url))

    const invalidateProjectData = () => {
      const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_PROJECT_DATA_ID)
      if (mod) server.moduleGraph.invalidateModule(mod)
      server.ws.send({ type: 'full-reload' })
    }

    const handleProjectFileChange = (filePath) => {
      const relativePath = path.relative(projectsDir, filePath)
      const segments = relativePath.split(path.sep)
      const isProjectJson =
        !relativePath.startsWith('..') &&
        !path.isAbsolute(relativePath) &&
        segments.length === 2 &&
        segments[1] === 'project.json'

      if (!isProjectJson) return
      invalidateProjectData()
    }

    server.watcher.on('add', handleProjectFileChange)
    server.watcher.on('change', handleProjectFileChange)
    server.watcher.on('unlink', handleProjectFileChange)

    server.middlewares.use(async (req, res, next) => {
      const pathname = (req.url || '').split('?')[0]
      if (!pathname.startsWith('/__admin/')) {
        next()
        return
      }

      try {
        if (req.method === 'GET' && pathname === '/__admin/ping') {
          sendJson(res, 200, { ok: true, mode: 'local' })
          return
        }

        if (req.method === 'GET' && pathname === '/__admin/projects') {
          const { catalog, projects } = loadProjectsFromDisk(projectsDir)
          sendJson(res, 200, {
            projects: catalog.map((c) => projects[c.slug]).filter(Boolean),
          })
          return
        }

        if (req.method === 'POST' && pathname === '/__admin/save-project') {
          const body = await readJsonBody(req)
          const { slug, previousSlug, project, mediaFiles = [] } = body || {}

          if (!isValidSlug(slug)) {
            sendJson(res, 400, { error: 'Invalid project slug.' })
            return
          }
          if (!project || typeof project !== 'object') {
            sendJson(res, 400, { error: 'Missing project data.' })
            return
          }

          const targetDir = path.join(projectsDir, slug)
          if (previousSlug && previousSlug !== slug) {
            if (!isValidSlug(previousSlug)) {
              sendJson(res, 400, { error: 'Invalid previousSlug.' })
              return
            }
            const oldDir = path.join(projectsDir, previousSlug)
            if (fs.existsSync(oldDir)) {
              if (fs.existsSync(targetDir)) {
                sendJson(res, 409, { error: `A project folder named "${slug}" already exists.` })
                return
              }
              fs.renameSync(oldDir, targetDir)
            }
          }

          fs.mkdirSync(path.join(targetDir, 'media'), { recursive: true })

          for (const file of mediaFiles) {
            if (!file || !isValidMediaRelPath(file.path) || typeof file.base64 !== 'string') {
              sendJson(res, 400, { error: 'Invalid media file entry.' })
              return
            }
            const destPath = path.join(targetDir, ...file.path.split('/'))
            fs.mkdirSync(path.dirname(destPath), { recursive: true })
            fs.writeFileSync(destPath, Buffer.from(file.base64, 'base64'))
          }

          const dataToWrite = { ...project, slug }
          fs.writeFileSync(
            path.join(targetDir, 'project.json'),
            JSON.stringify(dataToWrite, null, 2) + '\n',
            'utf8',
          )

          invalidateProjectData()
          sendJson(res, 200, { ok: true, slug })
          return
        }

        if (req.method === 'POST' && pathname === '/__admin/delete-project') {
          const body = await readJsonBody(req)
          const { slug } = body || {}
          if (!isValidSlug(slug)) {
            sendJson(res, 400, { error: 'Invalid project slug.' })
            return
          }
          const targetDir = path.join(projectsDir, slug)
          if (fs.existsSync(targetDir)) {
            fs.rmSync(targetDir, { recursive: true, force: true })
          }
          invalidateProjectData()
          sendJson(res, 200, { ok: true })
          return
        }

        if (req.method === 'POST' && pathname === '/__admin/reorder-projects') {
          const body = await readJsonBody(req)
          const { slugs } = body || {}
          if (!Array.isArray(slugs) || slugs.some((s) => !isValidSlug(s))) {
            sendJson(res, 400, { error: 'Invalid slugs list.' })
            return
          }
          slugs.forEach((slug, index) => {
            const jsonPath = path.join(projectsDir, slug, 'project.json')
            if (!fs.existsSync(jsonPath)) return
            const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'))
            data.display_order = index
            fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2) + '\n', 'utf8')
          })
          invalidateProjectData()
          sendJson(res, 200, { ok: true })
          return
        }

        sendJson(res, 404, { error: 'Unknown admin endpoint.' })
      } catch (err) {
        sendJson(res, 500, { error: err?.message || 'Admin server error.' })
      }
    })
  },
}

const inlineStaticAssetsPlugin = {
  name: 'inline-static-assets',
  apply: 'build',
  closeBundle() {
    const distDir = fileURLToPath(new URL('./dist', import.meta.url))
    const htmlPath = path.join(distDir, 'index.html')
    let html = fs.readFileSync(htmlPath, 'utf8')
    let inlineScript = ''
    const generatedAssets = []

    html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, (_tag, src) => {
      const assetPath = path.join(distDir, src.replace(/^\.\//, ''))
      const js = fs.readFileSync(assetPath, 'utf8')
      generatedAssets.push(assetPath)
      inlineScript = `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>`
      return ''
    })
    html = html.replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/g, (_tag, href) => {
      const assetPath = path.join(distDir, href.replace(/^\.\//, ''))
      const css = fs.readFileSync(assetPath, 'utf8')
      generatedAssets.push(assetPath)
      return `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`
    })

    // Keeping type="module" supports Rollup ES module output (e.g. export default ...)
    // while staying self-contained with zero external fetches (works on GitHub Pages and file://).
    const bodyEnd = html.lastIndexOf('</body>')
    if (bodyEnd === -1 || !inlineScript) {
      throw new Error('Could not inline the application script into the generated HTML')
    }
    html = `${html.slice(0, bodyEnd)}${inlineScript}\n  ${html.slice(bodyEnd)}`

    fs.writeFileSync(htmlPath, html)

    // These two Vite bundles now live in index.html; remove the duplicate files
    // so the static export contains only assets it actually references.
    for (const assetPath of generatedAssets) fs.unlinkSync(assetPath)
    const assetsDir = path.join(distDir, 'assets')
    if (fs.existsSync(assetsDir) && fs.readdirSync(assetsDir).length === 0) {
      fs.rmdirSync(assetsDir)
    }
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    projectDataPlugin,
    inlineStaticAssetsPlugin,
  ],
  // Relative asset paths make the production build work from any folder,
  // including when index.html is opened directly from disk.
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
