import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  Save,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  Pencil,
  Settings,
  RefreshCw,
  Check,
  AlertTriangle,
  ExternalLink,
  Lock,
  Unlock,
  Loader2,
  X,
} from "lucide-react";
import AdminRichTextEditor from "@/components/admin/AdminRichTextEditor";
import AdminMediaInput from "@/components/admin/AdminMediaInput";
import ContentBlockEditor from "@/components/admin/ContentBlockEditor";
import AdminProjectPreview from "@/components/admin/AdminProjectPreview";
import {
  clearGitHubConfig,
  createEmptyProject,
  deleteProjectGitHub,
  deleteProjectLocal,
  detectLocalAdmin,
  fileToBase64,
  isValidSlug,
  loadCustomTags,
  loadGitHubConfig,
  loadProjectsFromBundle,
  loadProjectsFromGitHub,
  loadProjectsFromLocal,
  mergeUniqueTags,
  normalizeMediaForStorage,
  reorderProjectsGitHub,
  reorderProjectsLocal,
  resolveAdminPreviewMedia,
  sanitizeFilename,
  saveCustomTags,
  saveGitHubConfig,
  saveProjectGitHub,
  saveProjectLocal,
  slugify,
  sortProjects,
  verifyGitHubConnection,
} from "@/lib/adminStorage";
import { toArray } from "@/lib/utils";

function TagListInput({ label, values, onChange, options = [], onAddOption, placeholder = "Add item..." }) {
  const [draft, setDraft] = useState("");
  const current = toArray(values);
  const selectedLower = new Set(current.map((v) => String(v).toLowerCase()));
  const optionsByLower = new Map(options.map((opt) => [String(opt).toLowerCase(), opt]));
  const allOptions = mergeUniqueTags(options, current);

  const toggleOption = (opt) => {
    const key = String(opt).toLowerCase();
    if (selectedLower.has(key)) {
      onChange(current.filter((v) => String(v).toLowerCase() !== key));
    } else {
      onChange([...current, opt]);
    }
  };

  const addItem = (raw) => {
    const clean = String(raw || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    const canonical = optionsByLower.get(key) || clean;
    if (!selectedLower.has(key)) {
      onChange([...current, canonical]);
    }
    if (!optionsByLower.has(key) && onAddOption) {
      onAddOption(clean);
    }
    setDraft("");
  };

  return (
    <div className="space-y-2.5">
      <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
        {label}
      </label>

      {allOptions.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {allOptions.map((opt) => {
            const selected = selectedLower.has(String(opt).toLowerCase());
            return (
              <button
                key={opt}
                type="button"
                onClick={() => toggleOption(opt)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
                  selected
                    ? "border-2 border-[#FF3CAC] bg-[#FF3CAC]/20 text-[#FF3CAC] font-bold"
                    : "border border-white/30 text-white/60 hover:border-[#FFEB3B] hover:text-[#FFEB3B]"
                }`}
              >
                {selected ? <Check size={11} /> : <span>+</span>}
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addItem(draft);
            }
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 border-2 border-white bg-[#0a0a0a] px-3 py-1.5 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
        />
        <button
          type="button"
          onClick={() => addItem(draft)}
          className="border-2 border-white px-3 py-1.5 font-mono text-[11px] uppercase hover:bg-white hover:text-[#080808] transition-colors"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function collectReferencedMedia(project) {
  const refs = new Set();
  const add = (val) => {
    if (typeof val === "string" && val.startsWith("media/")) refs.add(val);
  };
  add(project.cover_image);
  add(project.video_url);
  (project.screenshots || []).forEach(add);
  (project.content_blocks || []).forEach((b) => {
    add(b.image_url);
    add(b.video_url);
    add(b.gif_url);
    add(b.pdf_url);
    add(b.before_image);
    add(b.after_image);
    (b.images || []).forEach((entry) => {
      if (typeof entry === "string") add(entry);
      else if (entry && typeof entry === "object") add(entry.url);
    });
  });
  return refs;
}

function sanitizeProjectForSave(project, slug) {
  const norm = (val) => normalizeMediaForStorage(val, slug);
  const out = {
    ...project,
    slug,
    year: Number(project.year) || new Date().getFullYear(),
    display_order: Number.isFinite(Number(project.display_order)) ? Number(project.display_order) : 0,
    genre: toArray(project.genre),
    my_roles: toArray(project.my_roles),
    cover_image: norm(project.cover_image),
    video_url: norm(project.video_url),
    screenshots: (project.screenshots || []).map(norm).filter(Boolean),
    content_blocks: (project.content_blocks || []).map((block) => {
      const b = { ...block };
      if (b.image_url) b.image_url = norm(b.image_url);
      if (b.video_url) b.video_url = norm(b.video_url);
      if (b.gif_url) b.gif_url = norm(b.gif_url);
      if (b.pdf_url) b.pdf_url = norm(b.pdf_url);
      if (b.before_image) b.before_image = norm(b.before_image);
      if (b.after_image) b.after_image = norm(b.after_image);
      if (Array.isArray(b.images)) {
        b.images = b.images.map((entry) => {
          if (typeof entry === "string") return norm(entry);
          if (entry && typeof entry === "object") return { ...entry, url: norm(entry.url) };
          return entry;
        });
      }
      return b;
    }),
  };
  return out;
}

export default function Admin() {
  const [mode, setMode] = useState("initializing"); // initializing | local | github | readonly
  const [projects, setProjects] = useState([]);
  const [savedSlugsOrder, setSavedSlugsOrder] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null); // existing slug or "__new__"
  const [draft, setDraft] = useState(null);
  const [originalSlug, setOriginalSlug] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [activeTab, setActiveTab] = useState("edit"); // edit | preview
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null); // { type: "info"|"success"|"error", text, commitUrl?, actionsUrl? }
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [githubConfig, setGithubConfig] = useState(loadGitHubConfig);
  const [ghForm, setGhForm] = useState(loadGitHubConfig);
  const [showGhSettings, setShowGhSettings] = useState(false);
  const [showToken, setShowToken] = useState(false);

  const [pendingMedia, setPendingMedia] = useState({});
  const pendingMediaRef = useRef({});

  const revokeAllPendingMedia = useCallback(() => {
    Object.values(pendingMediaRef.current).forEach((entry) => {
      if (entry?.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    });
    pendingMediaRef.current = {};
    setPendingMedia({});
  }, []);

  useEffect(() => {
    return () => {
      Object.values(pendingMediaRef.current).forEach((entry) => {
        if (entry?.objectUrl) URL.revokeObjectURL(entry.objectUrl);
      });
    };
  }, []);

  const selectExistingProject = useCallback(
    (project) => {
      revokeAllPendingMedia();
      setSelectedKey(project.slug);
      setOriginalSlug(project.slug);
      setDraft(JSON.parse(JSON.stringify(project)));
      setSlugTouched(true);
      setDirty(false);
      setConfirmDelete(false);
    },
    [revokeAllPendingMedia],
  );

  const applyLoadedProjects = useCallback(
    (list, preferredSlug = null) => {
      const sorted = sortProjects(list);
      setProjects(sorted);
      setSavedSlugsOrder(sorted.map((p) => p.slug));
      const target =
        (preferredSlug && sorted.find((p) => p.slug === preferredSlug)) ||
        sorted[0] ||
        null;
      if (target) {
        selectExistingProject(target);
      } else {
        setSelectedKey(null);
        setOriginalSlug(null);
        setDraft(null);
      }
    },
    [selectExistingProject],
  );

  const initialize = useCallback(async () => {
    setMode("initializing");
    setStatus(null);

    const isLocal = await detectLocalAdmin();
    if (isLocal) {
      try {
        const list = await loadProjectsFromLocal();
        setMode("local");
        applyLoadedProjects(list);
      } catch (err) {
        setMode("readonly");
        applyLoadedProjects(loadProjectsFromBundle());
        setStatus({ type: "error", text: err?.message || "No se pudo cargar en modo local." });
      }
      return;
    }

    const savedCfg = loadGitHubConfig();
    if (savedCfg.token) {
      try {
        const list = await loadProjectsFromGitHub(savedCfg);
        setGithubConfig(savedCfg);
        setGhForm(savedCfg);
        setMode("github");
        applyLoadedProjects(list);
      } catch (err) {
        setMode("readonly");
        applyLoadedProjects(loadProjectsFromBundle());
        setShowGhSettings(true);
        setStatus({
          type: "error",
          text: err?.message || "No se pudo conectar con GitHub. Revisa tu token.",
        });
      }
      return;
    }

    setMode("readonly");
    applyLoadedProjects(loadProjectsFromBundle());
    setShowGhSettings(true);
  }, [applyLoadedProjects]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  const [customTags, setCustomTags] = useState(loadCustomTags);

  const rememberTag = useCallback((kind, value) => {
    const clean = String(value || "").trim();
    if (!clean) return;
    setCustomTags((prev) => {
      const next = {
        ...prev,
        [kind]: mergeUniqueTags(prev[kind], [clean]),
      };
      return saveCustomTags(next);
    });
  }, []);

  const allGenres = useMemo(
    () =>
      mergeUniqueTags(
        projects.flatMap((p) => toArray(p.genre)),
        toArray(draft?.genre),
        customTags.genres,
      ),
    [projects, draft?.genre, customTags.genres],
  );
  const allRoles = useMemo(
    () =>
      mergeUniqueTags(
        projects.flatMap((p) => toArray(p.my_roles)),
        toArray(draft?.my_roles),
        customTags.roles,
      ),
    [projects, draft?.my_roles, customTags.roles],
  );

  const orderChanged = useMemo(() => {
    if (projects.length !== savedSlugsOrder.length) return false;
    return projects.some((p, i) => p.slug !== savedSlugsOrder[i]);
  }, [projects, savedSlugsOrder]);

  const canSave = mode === "local" || mode === "github";

  const handleSelectProject = (project) => {
    if (project.slug === selectedKey) return;
    if (dirty && !window.confirm("Tienes cambios sin guardar. ¿Seguro que quieres cambiar de proyecto?")) {
      return;
    }
    setStatus(null);
    selectExistingProject(project);
  };

  const handleNewProject = () => {
    if (dirty && !window.confirm("Tienes cambios sin guardar. ¿Seguro que quieres crear un proyecto nuevo?")) {
      return;
    }
    revokeAllPendingMedia();
    setStatus(null);
    setSelectedKey("__new__");
    setOriginalSlug(null);
    setDraft(createEmptyProject(projects.length));
    setSlugTouched(false);
    setDirty(true);
    setConfirmDelete(false);
    setActiveTab("edit");
  };

  const updateDraft = (patch) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      if ("title" in patch && !originalSlug && !slugTouched) {
        next.slug = slugify(patch.title);
      }
      return next;
    });
    setDirty(true);
  };

  const handleUploadFile = async (file, prefix = "media") => {
    const cleanName = sanitizeFilename(file.name);
    let relPath = `media/${prefix ? `${prefix}-` : ""}${cleanName}`;
    let counter = 2;
    while (pendingMediaRef.current[relPath]) {
      const dot = cleanName.lastIndexOf(".");
      const stem = dot > 0 ? cleanName.slice(0, dot) : cleanName;
      const ext = dot > 0 ? cleanName.slice(dot) : "";
      relPath = `media/${prefix ? `${prefix}-` : ""}${stem}-${counter}${ext}`;
      counter += 1;
    }

    const [base64] = await Promise.all([fileToBase64(file)]);
    const objectUrl = URL.createObjectURL(file);
    const entry = { base64, objectUrl, name: file.name, size: file.size };
    pendingMediaRef.current = { ...pendingMediaRef.current, [relPath]: entry };
    setPendingMedia(pendingMediaRef.current);
    return relPath;
  };

  const resolvePreviewUrl = useCallback(
    (value) =>
      resolveAdminPreviewMedia(value, draft?.slug || originalSlug || "", pendingMedia, mode, githubConfig),
    [draft?.slug, originalSlug, pendingMedia, mode, githubConfig],
  );

  const handleConnectGitHub = async (event) => {
    event.preventDefault();
    setBusy(true);
    setStatus({ type: "info", text: "Verificando conexión con GitHub..." });
    try {
      const info = await verifyGitHubConnection(ghForm);
      const saved = saveGitHubConfig({
        ...ghForm,
        branch: ghForm.branch || info.defaultBranch || "main",
      });
      setGithubConfig(saved);
      setGhForm(saved);
      const list = await loadProjectsFromGitHub(saved);
      setMode("github");
      setShowGhSettings(false);
      applyLoadedProjects(list, originalSlug);
      setStatus({
        type: "success",
        text: `Conectado a ${info.repoFullName} (${saved.branch}). Ya puedes crear, editar y publicar proyectos.`,
      });
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "Error al conectar con GitHub." });
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnectGitHub = () => {
    clearGitHubConfig();
    const emptyCfg = loadGitHubConfig();
    setGithubConfig(emptyCfg);
    setGhForm(emptyCfg);
    setMode("readonly");
    setShowGhSettings(true);
    setStatus({ type: "info", text: "Token eliminado de este navegador." });
  };

  const handleRefresh = async () => {
    if (dirty && !window.confirm("Tienes cambios sin guardar. ¿Recargar de todos modos?")) return;
    setBusy(true);
    setStatus({ type: "info", text: "Recargando proyectos..." });
    try {
      const list =
        mode === "local"
          ? await loadProjectsFromLocal()
          : mode === "github"
          ? await loadProjectsFromGitHub(githubConfig)
          : loadProjectsFromBundle();
      applyLoadedProjects(list, originalSlug);
      setStatus({ type: "success", text: "Proyectos actualizados." });
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "No se pudieron recargar los proyectos." });
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    if (!canSave) {
      setShowGhSettings(true);
      setStatus({ type: "error", text: "Conecta tu token de GitHub para poder guardar cambios online." });
      return;
    }

    const finalSlug = slugify(draft.slug || draft.title);
    if (!isValidSlug(finalSlug)) {
      setStatus({
        type: "error",
        text: "El slug no es válido. Usa solo minúsculas, números y guiones (ej: mi-nuevo-proyecto).",
      });
      return;
    }
    if (!String(draft.title || "").trim()) {
      setStatus({ type: "error", text: "El proyecto necesita un título." });
      return;
    }
    const duplicate = projects.find((p) => p.slug === finalSlug && p.slug !== originalSlug);
    if (duplicate) {
      setStatus({ type: "error", text: `Ya existe otro proyecto con el slug "${finalSlug}".` });
      return;
    }

    const cleanProject = sanitizeProjectForSave(draft, finalSlug);
    const referenced = collectReferencedMedia(cleanProject);
    const mediaFiles = Object.entries(pendingMediaRef.current)
      .filter(([relPath]) => referenced.has(relPath))
      .map(([relPath, entry]) => ({ path: relPath, base64: entry.base64 }));

    setBusy(true);
    setStatus({
      type: "info",
      text: mode === "github" ? "Subiendo cambios y creando commit en GitHub..." : "Guardando en disco...",
    });

    try {
      let result = null;
      if (mode === "local") {
        await saveProjectLocal({
          slug: finalSlug,
          previousSlug: originalSlug,
          project: cleanProject,
          mediaFiles,
        });
      } else {
        result = await saveProjectGitHub(githubConfig, {
          slug: finalSlug,
          previousSlug: originalSlug,
          project: cleanProject,
          mediaFiles,
        });
      }

      const nextList = sortProjects(
        originalSlug
          ? projects.map((p) => (p.slug === originalSlug ? cleanProject : p))
          : [...projects, cleanProject],
      );

      revokeAllPendingMedia();
      setProjects(nextList);
      setSavedSlugsOrder(nextList.map((p) => p.slug));
      setSelectedKey(finalSlug);
      setOriginalSlug(finalSlug);
      setDraft(JSON.parse(JSON.stringify(cleanProject)));
      setSlugTouched(true);
      setDirty(false);

      setStatus({
        type: "success",
        text:
          mode === "github"
            ? "¡Commit publicado en GitHub! GitHub Actions actualizará tu web en 1–2 minutos."
            : `Proyecto guardado en public/projects/${finalSlug}/project.json.`,
        commitUrl: result?.commitUrl,
        actionsUrl: result?.actionsUrl,
      });
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "No se pudo guardar el proyecto." });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!originalSlug) {
      revokeAllPendingMedia();
      setStatus(null);
      setConfirmDelete(false);
      const fallback = projects[0] || null;
      if (fallback) {
        selectExistingProject(fallback);
      } else {
        setSelectedKey(null);
        setOriginalSlug(null);
        setDraft(null);
        setDirty(false);
      }
      return;
    }

    if (!canSave) {
      setShowGhSettings(true);
      setStatus({ type: "error", text: "Conecta tu token de GitHub para eliminar proyectos." });
      return;
    }

    setBusy(true);
    setStatus({ type: "info", text: `Eliminando "${draft?.title || originalSlug}"...` });

    try {
      let result = null;
      if (mode === "local") {
        await deleteProjectLocal(originalSlug);
      } else {
        result = await deleteProjectGitHub(githubConfig, originalSlug, draft?.title);
      }

      const remaining = projects.filter((p) => p.slug !== originalSlug);
      setConfirmDelete(false);
      revokeAllPendingMedia();
      applyLoadedProjects(remaining);

      setStatus({
        type: "success",
        text:
          mode === "github"
            ? "Proyecto eliminado en GitHub. La web se reconstruirá en 1–2 minutos."
            : "Proyecto eliminado del disco.",
        commitUrl: result?.commitUrl,
        actionsUrl: result?.actionsUrl,
      });
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "No se pudo eliminar el proyecto." });
    } finally {
      setBusy(false);
    }
  };

  const moveProjectInList = (from, to) => {
    if (to < 0 || to >= projects.length) return;
    const next = [...projects];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    const reindexed = next.map((p, idx) => ({ ...p, display_order: idx }));
    setProjects(reindexed);
    if (draft && originalSlug) {
      const updatedSelf = reindexed.find((p) => p.slug === originalSlug);
      if (updatedSelf) setDraft((prev) => (prev ? { ...prev, display_order: updatedSelf.display_order } : prev));
    }
  };

  const handleSaveOrder = async () => {
    if (!canSave) {
      setShowGhSettings(true);
      return;
    }
    setBusy(true);
    setStatus({ type: "info", text: "Guardando nuevo orden de proyectos..." });
    try {
      let result = null;
      if (mode === "local") {
        await reorderProjectsLocal(projects.map((p) => p.slug));
      } else {
        result = await reorderProjectsGitHub(githubConfig, projects);
      }
      setSavedSlugsOrder(projects.map((p) => p.slug));
      setStatus({
        type: "success",
        text:
          mode === "github"
            ? "Orden guardado en un único commit de GitHub."
            : "Orden actualizado en disco.",
        commitUrl: result?.commitUrl,
        actionsUrl: result?.actionsUrl,
      });
    } catch (err) {
      setStatus({ type: "error", text: err?.message || "No se pudo guardar el orden." });
    } finally {
      setBusy(false);
    }
  };

  const modeBadge =
    mode === "local"
      ? { label: "Local Dev Mode", color: "#3CFF9C" }
      : mode === "github"
      ? { label: `GitHub: ${githubConfig.owner}/${githubConfig.repo}`, color: "#FFEB3B" }
      : { label: "Read-Only Preview", color: "#FF3CAC" };

  return (
    <div className="max-w-[1500px] mx-auto px-4 md:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b-4 border-white pb-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-heading uppercase font-extrabold text-4xl md:text-6xl leading-none tracking-tight">
              Admin <span className="text-[#FF3CAC]">Panel</span>
            </h1>
            <span
              className="inline-flex items-center gap-1.5 border-2 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest"
              style={{ borderColor: modeBadge.color, color: modeBadge.color }}
            >
              {canSave ? <Unlock size={12} /> : <Lock size={12} />}
              {modeBadge.label}
            </span>
          </div>
          <p className="font-mono text-xs uppercase text-white/50">
            Edita proyectos, bloques y orden manteniendo el 100% de la estética del portfolio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={busy || mode === "initializing"}
            className="inline-flex items-center gap-1.5 border-2 border-white px-3 py-2 font-mono text-[11px] uppercase tracking-wider hover:bg-white hover:text-[#080808] disabled:opacity-40 transition-colors"
          >
            <RefreshCw size={13} className={busy ? "animate-spin" : ""} /> Refresh
          </button>
          {mode !== "local" && (
            <button
              type="button"
              onClick={() => setShowGhSettings((s) => !s)}
              className="inline-flex items-center gap-1.5 border-2 border-[#FFEB3B] px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-[#FFEB3B] hover:bg-[#FFEB3B] hover:text-[#080808] transition-colors"
            >
              <Settings size={13} /> GitHub Settings
            </button>
          )}
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 border-2 border-white/50 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-white/70 hover:border-white hover:text-white transition-colors"
          >
            View Portfolio
          </Link>
        </div>
      </div>

      {/* GitHub Settings Drawer */}
      {showGhSettings && mode !== "local" && (
        <form
          onSubmit={handleConnectGitHub}
          className="border-4 border-[#FFEB3B] bg-[#111] p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-heading uppercase font-extrabold text-2xl text-[#FFEB3B]">
                Conectar con GitHub (solo en este navegador)
              </h2>
              <p className="font-body text-sm text-white/70">
                Tu token se guarda únicamente en el <code className="text-[#FFEB3B]">localStorage</code> de este navegador y nunca se sube al repositorio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGhSettings(false)}
              className="p-1.5 border border-white/30 text-white/60 hover:border-white hover:text-white"
              aria-label="Close settings"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">Owner</label>
              <input
                type="text"
                value={ghForm.owner}
                onChange={(e) => setGhForm({ ...ghForm, owner: e.target.value })}
                className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">Repo</label>
              <input
                type="text"
                value={ghForm.repo}
                onChange={(e) => setGhForm({ ...ghForm, repo: e.target.value })}
                className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">Branch</label>
              <input
                type="text"
                value={ghForm.branch}
                onChange={(e) => setGhForm({ ...ghForm, branch: e.target.value })}
                className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                Fine-Grained Personal Access Token
              </label>
              <a
                href="https://github.com/settings/personal-access-tokens/new"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#FF3CAC] hover:underline"
              >
                Crear token en GitHub <ExternalLink size={11} />
              </a>
            </div>
            <div className="flex gap-2">
              <input
                type={showToken ? "text" : "password"}
                value={ghForm.token}
                onChange={(e) => setGhForm({ ...ghForm, token: e.target.value })}
                placeholder="github_pat_..."
                className="flex-1 min-w-0 border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="border-2 border-white/50 px-3 py-2 font-mono text-[10px] uppercase text-white/70 hover:border-white hover:text-white"
              >
                {showToken ? "Hide" : "Show"}
              </button>
            </div>
            <p className="font-mono text-[10px] text-white/50">
              Permiso necesario: Repository access → Only select repositories →{" "}
              <span className="text-white">{ghForm.owner}/{ghForm.repo}</span> → Permissions → Repository permissions →{" "}
              <span className="text-[#FFEB3B]">Contents: Read and write</span>.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 border-2 border-[#FFEB3B] bg-[#FFEB3B] px-4 py-2 font-heading uppercase text-lg text-[#080808] hover:opacity-90 disabled:opacity-50"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              Connect &amp; Save
            </button>
            {githubConfig.token && (
              <button
                type="button"
                onClick={handleDisconnectGitHub}
                className="inline-flex items-center gap-2 border-2 border-[#FF3C3C] px-4 py-2 font-mono text-xs uppercase text-[#FF3C3C] hover:bg-[#FF3C3C] hover:text-black"
              >
                Disconnect
              </button>
            )}
          </div>
        </form>
      )}

      {/* Status Banner */}
      {status && (
        <div
          className="border-4 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 font-mono text-xs"
          style={{
            borderColor:
              status.type === "error" ? "#FF3C3C" : status.type === "success" ? "#3CFF9C" : "#FFEB3B",
            backgroundColor:
              status.type === "error"
                ? "rgba(255,60,60,0.1)"
                : status.type === "success"
                ? "rgba(60,255,156,0.1)"
                : "rgba(255,235,59,0.1)",
            color:
              status.type === "error" ? "#FF3C3C" : status.type === "success" ? "#3CFF9C" : "#FFEB3B",
          }}
        >
          <div className="flex items-start gap-2">
            {status.type === "error" ? (
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            ) : status.type === "success" ? (
              <Check size={16} className="shrink-0 mt-0.5" />
            ) : (
              <Loader2 size={16} className="shrink-0 mt-0.5 animate-spin" />
            )}
            <span>{status.text}</span>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            {status.commitUrl && (
              <a
                href={status.commitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline hover:opacity-80"
              >
                Ver commit <ExternalLink size={12} />
              </a>
            )}
            {status.actionsUrl && (
              <a
                href={status.actionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline hover:opacity-80"
              >
                Ver deploy <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      )}

      {mode === "initializing" ? (
        <div className="text-center py-24 font-mono uppercase text-white/50">
          Loading admin workspace...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-6 items-start">
          {/* Sidebar */}
          <aside className="border-4 border-white bg-[#111] p-4 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading uppercase font-extrabold text-2xl">
                Projects <span className="text-[#FFEB3B]">({projects.length})</span>
              </h2>
              <button
                type="button"
                onClick={handleNewProject}
                className="inline-flex items-center gap-1 border-2 border-[#FF3CAC] bg-[#FF3CAC] px-2.5 py-1 font-mono text-[10px] uppercase font-bold text-[#080808] hover:opacity-90"
              >
                <Plus size={13} /> New
              </button>
            </div>

            {orderChanged && (
              <button
                type="button"
                onClick={handleSaveOrder}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 border-2 border-[#FFEB3B] bg-[#FFEB3B] px-3 py-2 font-mono text-xs uppercase font-bold text-[#080808] hover:opacity-90 disabled:opacity-50"
              >
                <Save size={14} /> Save Order
              </button>
            )}

            <div className="space-y-2 max-h-[68vh] overflow-y-auto pr-1">
              {projects.map((p, idx) => {
                const isSelected = selectedKey === p.slug;
                const thumb = resolveAdminPreviewMedia(
                  p.cover_image,
                  p.slug,
                  null,
                  mode,
                  githubConfig,
                );
                return (
                  <div
                    key={p.slug}
                    className={`border-2 p-2 flex items-center gap-2 transition-colors ${
                      isSelected
                        ? "border-[#FF3CAC] bg-[#FF3CAC]/15"
                        : "border-white/25 bg-[#0a0a0a] hover:border-white/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectProject(p)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={p.title || p.slug}
                          className="w-12 h-9 object-cover border border-white/20 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-9 border border-dashed border-white/20 shrink-0 flex items-center justify-center font-mono text-[8px] text-white/30">
                          NO IMG
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="font-heading uppercase font-bold text-base leading-tight truncate">
                          {p.title || p.slug}
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-white/50">
                          <span>#{idx}</span>
                          <span>·</span>
                          <span>{p.year || "—"}</span>
                          {p.is_published === false && (
                            <span className="text-[#FFEB3B]">· DRAFT</span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-col gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveProjectInList(idx, idx - 1)}
                        disabled={idx === 0}
                        aria-label="Move project up"
                        className="p-0.5 border border-white/25 text-white/60 hover:border-white hover:text-white disabled:opacity-20"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveProjectInList(idx, idx + 1)}
                        disabled={idx === projects.length - 1}
                        aria-label="Move project down"
                        className="p-0.5 border border-white/25 text-white/60 hover:border-white hover:text-white disabled:opacity-20"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {selectedKey === "__new__" && (
                <div className="border-2 border-[#3CFF9C] bg-[#3CFF9C]/10 p-2 font-mono text-[11px] uppercase text-[#3CFF9C]">
                  ● Unsaved New Project
                </div>
              )}
            </div>
          </aside>

          {/* Main Editor / Preview */}
          <div className="space-y-6 min-w-0">
            {!draft ? (
              <div className="border-4 border-white/30 bg-[#111] p-12 text-center space-y-4">
                <p className="font-mono text-xs uppercase text-white/50">
                  Select a project from the sidebar or create a new one.
                </p>
                <button
                  type="button"
                  onClick={handleNewProject}
                  className="inline-flex items-center gap-2 border-4 border-[#FF3CAC] bg-[#FF3CAC] px-5 py-2.5 font-heading uppercase text-xl text-[#080808]"
                >
                  <Plus size={18} /> New Project
                </button>
              </div>
            ) : (
              <>
                {/* Sticky Action Toolbar */}
                <div className="sticky top-14 z-30 border-4 border-white bg-[#080808]/95 backdrop-blur px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("edit")}
                      className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                        activeTab === "edit"
                          ? "border-[#FFEB3B] bg-[#FFEB3B] text-[#080808]"
                          : "border-white/40 text-white/70 hover:border-white hover:text-white"
                      }`}
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("preview")}
                      className={`inline-flex items-center gap-1.5 border-2 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider transition-colors ${
                        activeTab === "preview"
                          ? "border-[#FF3CAC] bg-[#FF3CAC] text-[#080808]"
                          : "border-white/40 text-white/70 hover:border-white hover:text-white"
                      }`}
                    >
                      <Eye size={13} /> Live Preview
                    </button>

                    {dirty && (
                      <span className="border border-[#FFEB3B] px-2 py-0.5 font-mono text-[10px] uppercase text-[#FFEB3B]">
                        Unsaved changes
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {originalSlug && !confirmDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 border-2 border-[#FF3C3C]/70 px-3 py-1.5 font-mono text-[11px] uppercase text-[#FF3C3C] hover:bg-[#FF3C3C] hover:text-black disabled:opacity-40 transition-colors"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    )}

                    {confirmDelete && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={busy}
                          className="border-2 border-[#FF3C3C] bg-[#FF3C3C] px-3 py-1.5 font-mono text-[11px] uppercase font-bold text-black"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="border-2 border-white/40 px-3 py-1.5 font-mono text-[11px] uppercase text-white/70"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={busy || !canSave}
                      title={!canSave ? "Conecta tu token de GitHub primero" : "Guardar y publicar"}
                      className="inline-flex items-center gap-2 border-2 border-[#3CFF9C] bg-[#3CFF9C] px-4 py-1.5 font-heading uppercase font-extrabold text-lg text-[#080808] hover:opacity-90 disabled:opacity-40 transition-opacity"
                    >
                      {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                      {mode === "local" ? "Save Local" : "Save & Publish"}
                    </button>
                  </div>
                </div>

                {activeTab === "preview" ? (
                  <AdminProjectPreview
                    project={draft}
                    pendingMedia={pendingMedia}
                    mode={mode}
                    githubConfig={githubConfig}
                  />
                ) : (
                  <div className="space-y-6">
                    {/* Metadata */}
                    <section className="border-4 border-white bg-[#111] p-6 space-y-5">
                      <h3 className="font-heading uppercase font-extrabold text-2xl">
                        Project Metadata
                      </h3>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Title *
                          </label>
                          <input
                            type="text"
                            value={draft.title || ""}
                            onChange={(e) => updateDraft({ title: e.target.value })}
                            placeholder="Project title"
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-heading text-2xl uppercase text-white placeholder:text-white/25 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Slug (folder / URL id) *
                          </label>
                          <input
                            type="text"
                            value={draft.slug || ""}
                            onChange={(e) => {
                              setSlugTouched(true);
                              updateDraft({ slug: slugify(e.target.value) });
                            }}
                            placeholder="mi-nuevo-proyecto"
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-sm text-[#FFEB3B] placeholder:text-white/25 focus:border-[#FFEB3B] focus:outline-none"
                          />
                          <p className="font-mono text-[10px] text-white/40">
                            Se guardará en public/projects/{draft.slug || "<slug>"}/project.json
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Year
                          </label>
                          <input
                            type="number"
                            value={draft.year || ""}
                            onChange={(e) => updateDraft({ year: e.target.value })}
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-sm text-white focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Engine
                          </label>
                          <input
                            type="text"
                            value={draft.engine || ""}
                            onChange={(e) => updateDraft({ engine: e.target.value })}
                            placeholder="Unity / UE5 / Godot"
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-sm text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Quick Glance Size
                          </label>
                          <select
                            value={draft.quick_glance_size || "small"}
                            onChange={(e) => updateDraft({ quick_glance_size: e.target.value })}
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-sm text-white focus:border-[#FFEB3B] focus:outline-none"
                          >
                            <option value="small">Small (1x1)</option>
                            <option value="medium">Medium (2x1)</option>
                            <option value="large">Large (2x2)</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Display Order
                          </label>
                          <input
                            type="number"
                            value={draft.display_order ?? 0}
                            onChange={(e) => updateDraft({ display_order: Number(e.target.value) })}
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-sm text-white focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest">
                          <input
                            type="checkbox"
                            checked={draft.is_published !== false}
                            onChange={(e) => updateDraft({ is_published: e.target.checked })}
                            className="w-4 h-4 accent-[#3CFF9C]"
                          />
                          Published (visible in portfolio)
                        </label>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                          Short Description (shown on project card)
                        </label>
                        <input
                          type="text"
                          value={draft.short_description || ""}
                          onChange={(e) => updateDraft({ short_description: e.target.value })}
                          placeholder="One-line tagline for the Archive Grid card..."
                          className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-body text-sm text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <TagListInput
                          label="Genres"
                          values={draft.genre}
                          onChange={(genre) => updateDraft({ genre })}
                          options={allGenres}
                          onAddOption={(tag) => rememberTag("genres", tag)}
                          placeholder="e.g. diorama, puzzle..."
                        />
                        <TagListInput
                          label="My Roles"
                          values={draft.my_roles}
                          onChange={(my_roles) => updateDraft({ my_roles })}
                          options={allRoles}
                          onAddOption={(tag) => rememberTag("roles", tag)}
                          placeholder="e.g. Technical Artist, Lighting..."
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <AdminMediaInput
                          label="Cover Image"
                          value={draft.cover_image || ""}
                          onChange={(val) => updateDraft({ cover_image: val })}
                          onUploadFile={(file) => handleUploadFile(file, "cover")}
                          resolvePreviewUrl={resolvePreviewUrl}
                          accept="image/*"
                        />
                        <AdminMediaInput
                          label="Hero Video URL (optional, top of page)"
                          value={draft.video_url || ""}
                          onChange={(val) => updateDraft({ video_url: val })}
                          onUploadFile={(file) => handleUploadFile(file, "hero-video")}
                          resolvePreviewUrl={resolvePreviewUrl}
                          accept="video/mp4,video/webm,video/*"
                          placeholder="https://youtu.be/... or leave empty"
                          showPreview={false}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Play Link (optional)
                          </label>
                          <input
                            type="url"
                            value={draft.play_link || ""}
                            onChange={(e) => updateDraft({ play_link: e.target.value })}
                            placeholder="https://lluc-gaux.itch.io/..."
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Download Link (optional)
                          </label>
                          <input
                            type="url"
                            value={draft.download_link || ""}
                            onChange={(e) => updateDraft({ download_link: e.target.value })}
                            placeholder="https://..."
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                      </div>
                    </section>

                    {/* Rich Text Side Column Fields */}
                    <section className="border-4 border-white bg-[#111] p-6 space-y-5">
                      <h3 className="font-heading uppercase font-extrabold text-2xl">
                        Left Column Sections
                      </h3>

                      <div className="space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                          Short Summary (optional)
                        </label>
                        <AdminRichTextEditor
                          value={draft.short_summary || ""}
                          onChange={(html) => updateDraft({ short_summary: html || null })}
                          placeholder="Brief summary shown on the left column..."
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                          Contribution Breakdown
                        </label>
                        <AdminRichTextEditor
                          value={draft.contributions || draft.description || ""}
                          onChange={(html) => updateDraft({ contributions: html })}
                          placeholder="Explain your role and contributions..."
                        />
                      </div>
                    </section>

                    {/* Content Blocks */}
                    <section className="border-4 border-white bg-[#111] p-6">
                      <ContentBlockEditor
                        blocks={draft.content_blocks || []}
                        onChange={(content_blocks) => updateDraft({ content_blocks })}
                        onUploadFile={handleUploadFile}
                        resolvePreviewUrl={resolvePreviewUrl}
                      />
                    </section>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
