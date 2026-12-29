import { catalog, projects as bundledProjects } from "virtual:static-project-data";

export const DEFAULT_GITHUB_CONFIG = {
  owner: "lluki99",
  repo: "llucgaux",
  branch: "main",
  token: "",
};

export const WARN_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_FILE_BYTES = 95 * 1024 * 1024;

const GH_CONFIG_STORAGE_KEY = "llucgaux_admin_gh_config";
const CUSTOM_TAGS_STORAGE_KEY = "llucgaux_admin_custom_tags";

export function mergeUniqueTags(...lists) {
  const seen = new Map();
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (typeof entry !== "string") continue;
      const clean = entry.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!seen.has(key)) seen.set(key, clean);
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

export function loadCustomTags() {
  try {
    const raw = localStorage.getItem(CUSTOM_TAGS_STORAGE_KEY);
    if (!raw) return { genres: [], roles: [] };
    const parsed = JSON.parse(raw);
    return {
      genres: mergeUniqueTags(parsed?.genres),
      roles: mergeUniqueTags(parsed?.roles),
    };
  } catch {
    return { genres: [], roles: [] };
  }
}

export function saveCustomTags({ genres = [], roles = [] }) {
  const clean = {
    genres: mergeUniqueTags(genres),
    roles: mergeUniqueTags(roles),
  };
  try {
    localStorage.setItem(CUSTOM_TAGS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

export function loadGitHubConfig() {
  try {
    const raw = localStorage.getItem(GH_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GITHUB_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      owner: (parsed.owner || DEFAULT_GITHUB_CONFIG.owner).trim(),
      repo: (parsed.repo || DEFAULT_GITHUB_CONFIG.repo).trim(),
      branch: (parsed.branch || DEFAULT_GITHUB_CONFIG.branch).trim(),
      token: (parsed.token || "").trim(),
    };
  } catch {
    return { ...DEFAULT_GITHUB_CONFIG };
  }
}

export function saveGitHubConfig(cfg) {
  const clean = {
    owner: (cfg.owner || DEFAULT_GITHUB_CONFIG.owner).trim(),
    repo: (cfg.repo || DEFAULT_GITHUB_CONFIG.repo).trim(),
    branch: (cfg.branch || DEFAULT_GITHUB_CONFIG.branch).trim(),
    token: (cfg.token || "").trim(),
  };
  localStorage.setItem(GH_CONFIG_STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function clearGitHubConfig() {
  localStorage.removeItem(GH_CONFIG_STORAGE_KEY);
}

export function slugify(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isValidSlug(slug) {
  return typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function sanitizeFilename(name) {
  const str = String(name || "file").trim();
  const lastDot = str.lastIndexOf(".");
  const rawBase = lastDot > 0 ? str.slice(0, lastDot) : str;
  const rawExt = lastDot > 0 ? str.slice(lastDot + 1) : "";
  const base = slugify(rawBase) || "media";
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ext ? `${base}.${ext}` : base;
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

function decodeBase64Utf8(base64) {
  const cleaned = String(base64 || "").replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export function normalizeMediaForStorage(value, slug) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (slug) {
    const prefix = `./projects/${slug}/`;
    if (trimmed.startsWith(prefix)) return trimmed.slice(prefix.length);
    const absPrefix = `/projects/${slug}/`;
    if (trimmed.startsWith(absPrefix)) return trimmed.slice(absPrefix.length);
  }
  return trimmed;
}

export function resolveAdminPreviewMedia(value, slug, pendingMedia, mode, githubConfig) {
  if (typeof value !== "string" || !value.trim()) return "";
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("blob:") || trimmed.startsWith("data:")) {
    return trimmed;
  }
  if (pendingMedia && pendingMedia[trimmed]?.objectUrl) {
    return pendingMedia[trimmed].objectUrl;
  }
  if (trimmed.startsWith("media/") && slug) {
    const isPdf = trimmed.toLowerCase().endsWith(".pdf");
    if (mode === "github" && githubConfig?.owner && githubConfig?.repo && !isPdf) {
      const branch = encodeURIComponent(githubConfig.branch || "main");
      return `https://raw.githubusercontent.com/${githubConfig.owner}/${githubConfig.repo}/${branch}/public/projects/${slug}/${trimmed}`;
    }
    return `./projects/${slug}/${trimmed}`;
  }
  return trimmed;
}

export function resolveProjectForPreview(project, pendingMedia, mode, githubConfig) {
  if (!project) return null;
  const slug = project.slug;
  const r = (val) => resolveAdminPreviewMedia(val, slug, pendingMedia, mode, githubConfig);

  const out = {
    ...project,
    id: slug || "preview",
    cover_image: r(project.cover_image),
    video_url: r(project.video_url),
  };

  if (Array.isArray(project.screenshots)) {
    out.screenshots = project.screenshots.map((s) => r(s));
  }

  if (Array.isArray(project.content_blocks)) {
    out.content_blocks = project.content_blocks.map((block) => {
      const b = { ...block };
      switch (block.type) {
        case "image":
          b.image_url = r(block.image_url);
          break;
        case "gallery":
          if (Array.isArray(block.images)) {
            b.images = block.images.map((entry) => {
              if (typeof entry === "string") return r(entry);
              if (entry && typeof entry === "object") {
                return { ...entry, url: r(entry.url) };
              }
              return entry;
            });
          }
          break;
        case "video":
          b.video_url = r(block.video_url);
          break;
        case "gif":
          b.gif_url = r(block.gif_url);
          break;
        case "pdf":
          b.pdf_url = r(block.pdf_url);
          break;
        case "before_after":
          b.before_image = r(block.before_image);
          b.after_image = r(block.after_image);
          break;
        default:
          break;
      }
      return b;
    });
  }

  return out;
}

export function createEmptyProject(displayOrder = 0) {
  return {
    slug: "",
    title: "",
    year: new Date().getFullYear(),
    engine: "",
    genre: [],
    my_roles: [],
    short_description: "",
    short_summary: "",
    contributions: "",
    description: "",
    cover_image: "",
    cover_image_show_in_quick_glance: true,
    video_url: "",
    play_link: "",
    download_link: "",
    quick_glance_size: "small",
    display_order: displayOrder,
    is_published: true,
    screenshots: [],
    content_blocks: [],
  };
}

export function sortProjects(list) {
  return [...list].sort((a, b) => {
    const ao = typeof a.display_order === "number" && Number.isFinite(a.display_order) ? a.display_order : Number.MAX_SAFE_INTEGER;
    const bo = typeof b.display_order === "number" && Number.isFinite(b.display_order) ? b.display_order : Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    const yd = (Number(b.year) || 0) - (Number(a.year) || 0);
    if (yd !== 0) return yd;
    return String(a.title || a.slug).localeCompare(String(b.title || b.slug));
  });
}

export function loadProjectsFromBundle() {
  return sortProjects(
    catalog.map((entry) => bundledProjects[entry.slug]).filter(Boolean).map((p) => JSON.parse(JSON.stringify(p))),
  );
}

// ---------------------------------------------------------------------------
// Local Vite dev middleware helpers
// ---------------------------------------------------------------------------

export async function detectLocalAdmin() {
  if (!import.meta.env.DEV) return false;
  try {
    const res = await fetch("/__admin/ping", { cache: "no-store" });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.ok);
  } catch {
    return false;
  }
}

export async function loadProjectsFromLocal() {
  const res = await fetch("/__admin/projects", { cache: "no-store" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not load local projects.");
  return sortProjects(data.projects || []);
}

export async function saveProjectLocal({ slug, previousSlug, project, mediaFiles }) {
  const res = await fetch("/__admin/save-project", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug, previousSlug, project, mediaFiles }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not save project locally.");
  return data;
}

export async function deleteProjectLocal(slug) {
  const res = await fetch("/__admin/delete-project", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not delete project locally.");
  return data;
}

export async function reorderProjectsLocal(slugs) {
  const res = await fetch("/__admin/reorder-projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slugs }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not reorder projects locally.");
  return data;
}

// ---------------------------------------------------------------------------
// GitHub REST / Git Data API helpers (online editing on GitHub Pages)
// ---------------------------------------------------------------------------

async function ghRequest(cfg, apiPath, options = {}) {
  const url = `https://api.github.com${apiPath}`;
  const res = await fetch(url, {
    ...options,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${cfg.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    let message = `GitHub API error (${res.status})`;
    try {
      const errData = await res.json();
      if (errData?.message) message = `${message}: ${errData.message}`;
    } catch {
      // ignore non-JSON body
    }
    if (res.status === 401) {
      message = "GitHub token inválido o expirado (401). Revisa tu token en GitHub Settings.";
    } else if (res.status === 403) {
      message = "Sin permisos suficientes en el repositorio (403). Asegúrate de darle Contents: Read and write.";
    }
    throw new Error(message);
  }

  return res.json();
}

export async function verifyGitHubConnection(cfg) {
  if (!cfg.owner || !cfg.repo || !cfg.token) {
    throw new Error("Rellena Owner, Repo y Personal Access Token.");
  }
  const repo = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}`);
  const canPush = Boolean(repo.permissions?.push);
  if (!canPush) {
    throw new Error("El token no tiene permiso de escritura (Contents: Read and write) en este repositorio.");
  }
  return {
    ok: true,
    repoFullName: repo.full_name,
    defaultBranch: repo.default_branch,
    canPush,
  };
}

export async function loadProjectsFromGitHub(cfg) {
  const branch = encodeURIComponent(cfg.branch || "main");
  const ref = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${branch}`);
  const commit = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/commits/${ref.object.sha}`);
  const tree = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/trees/${commit.tree.sha}?recursive=1`);

  const projectEntries = (tree.tree || [])
    .filter((item) => item.type === "blob" && /^public\/projects\/([^/]+)\/project\.json$/.test(item.path))
    .map((item) => ({
      slug: item.path.split("/")[2],
      sha: item.sha,
    }));

  const loaded = await Promise.all(
    projectEntries.map(async ({ slug, sha }) => {
      const blob = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/blobs/${sha}`);
      const text = decodeBase64Utf8(blob.content);
      const parsed = JSON.parse(text);
      return { ...parsed, slug };
    }),
  );

  return sortProjects(loaded);
}

async function createAtomicCommit(cfg, { baseCommitSha, baseTreeSha, treeEntries, message }) {
  const newTree = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/trees`, {
    method: "POST",
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries,
    }),
  });

  const newCommit = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/commits`, {
    method: "POST",
    body: JSON.stringify({
      message,
      tree: newTree.sha,
      parents: [baseCommitSha],
    }),
  });

  const branch = encodeURIComponent(cfg.branch || "main");
  await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/refs/heads/${branch}`, {
    method: "PATCH",
    body: JSON.stringify({
      sha: newCommit.sha,
      force: false,
    }),
  });

  return {
    commitSha: newCommit.sha,
    commitUrl: `https://github.com/${cfg.owner}/${cfg.repo}/commit/${newCommit.sha}`,
    actionsUrl: `https://github.com/${cfg.owner}/${cfg.repo}/actions`,
  };
}

export async function saveProjectGitHub(cfg, { slug, previousSlug, project, mediaFiles = [], commitMessage }) {
  const branch = encodeURIComponent(cfg.branch || "main");
  const ref = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${branch}`);
  const baseCommitSha = ref.object.sha;
  const baseCommit = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/commits/${baseCommitSha}`);
  const baseTreeSha = baseCommit.tree.sha;

  const treeEntries = [];
  const uploadedPaths = new Set();

  for (const file of mediaFiles) {
    const repoPath = `public/projects/${slug}/${file.path}`;
    const blob = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({
        content: file.base64,
        encoding: "base64",
      }),
    });
    treeEntries.push({
      path: repoPath,
      mode: "100644",
      type: "blob",
      sha: blob.sha,
    });
    uploadedPaths.add(repoPath);
  }

  if (previousSlug && previousSlug !== slug) {
    const fullTree = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/trees/${baseTreeSha}?recursive=1`);
    const oldPrefix = `public/projects/${previousSlug}/`;
    const newPrefix = `public/projects/${slug}/`;
    for (const item of fullTree.tree || []) {
      if (item.type !== "blob" || !item.path.startsWith(oldPrefix)) continue;
      const rel = item.path.slice(oldPrefix.length);
      if (rel !== "project.json") {
        const destPath = `${newPrefix}${rel}`;
        if (!uploadedPaths.has(destPath)) {
          treeEntries.push({
            path: destPath,
            mode: "100644",
            type: "blob",
            sha: item.sha,
          });
        }
      }
      treeEntries.push({
        path: item.path,
        mode: "100644",
        type: "blob",
        sha: null,
      });
    }
  }

  const projectJsonText = JSON.stringify({ ...project, slug }, null, 2) + "\n";
  const projectBlob = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/blobs`, {
    method: "POST",
    body: JSON.stringify({
      content: projectJsonText,
      encoding: "utf-8",
    }),
  });
  treeEntries.push({
    path: `public/projects/${slug}/project.json`,
    mode: "100644",
    type: "blob",
    sha: projectBlob.sha,
  });

  const action = previousSlug ? "Update" : "Add";
  const message = commitMessage || `${action} project: ${project.title || slug}`;

  return createAtomicCommit(cfg, { baseCommitSha, baseTreeSha, treeEntries, message });
}

export async function deleteProjectGitHub(cfg, slug, title) {
  const branch = encodeURIComponent(cfg.branch || "main");
  const ref = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${branch}`);
  const baseCommitSha = ref.object.sha;
  const baseCommit = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/commits/${baseCommitSha}`);
  const baseTreeSha = baseCommit.tree.sha;
  const fullTree = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/trees/${baseTreeSha}?recursive=1`);

  const prefix = `public/projects/${slug}/`;
  const treeEntries = (fullTree.tree || [])
    .filter((item) => item.type === "blob" && item.path.startsWith(prefix))
    .map((item) => ({
      path: item.path,
      mode: "100644",
      type: "blob",
      sha: null,
    }));

  if (treeEntries.length === 0) {
    throw new Error(`Project "${slug}" was not found in the repository.`);
  }

  return createAtomicCommit(cfg, {
    baseCommitSha,
    baseTreeSha,
    treeEntries,
    message: `Delete project: ${title || slug}`,
  });
}

export async function reorderProjectsGitHub(cfg, orderedProjects) {
  const branch = encodeURIComponent(cfg.branch || "main");
  const ref = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/ref/heads/${branch}`);
  const baseCommitSha = ref.object.sha;
  const baseCommit = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/commits/${baseCommitSha}`);
  const baseTreeSha = baseCommit.tree.sha;

  const treeEntries = [];
  for (let i = 0; i < orderedProjects.length; i += 1) {
    const project = orderedProjects[i];
    const updated = { ...project, display_order: i };
    const blob = await ghRequest(cfg, `/repos/${cfg.owner}/${cfg.repo}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({
        content: JSON.stringify(updated, null, 2) + "\n",
        encoding: "utf-8",
      }),
    });
    treeEntries.push({
      path: `public/projects/${project.slug}/project.json`,
      mode: "100644",
      type: "blob",
      sha: blob.sha,
    });
  }

  return createAtomicCommit(cfg, {
    baseCommitSha,
    baseTreeSha,
    treeEntries,
    message: "Reorder projects",
  });
}
