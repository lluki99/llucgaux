import React, { useRef, useState } from "react";
import {
  FileText,
  Image,
  Images,
  Video,
  Columns2,
  Globe,
  Code,
  MessageSquare,
  Quote,
  Film,
  File,
  ArrowUp,
  ArrowDown,
  Trash2,
  Copy,
  ChevronDown,
  ChevronRight,
  Plus,
  Upload,
  X,
} from "lucide-react";
import AdminRichTextEditor from "@/components/admin/AdminRichTextEditor";
import AdminMediaInput from "@/components/admin/AdminMediaInput";
import { LANG_LABELS } from "@/lib/codeLanguages";
import { getYouTubeVideoId } from "@/lib/video";
import { MAX_FILE_BYTES } from "@/lib/adminStorage";

const BLOCK_TYPES = [
  { type: "text", label: "Text", icon: FileText, color: "#FFFFFF" },
  { type: "image", label: "Image", icon: Image, color: "#FF3CAC" },
  { type: "gallery", label: "Gallery", icon: Images, color: "#FF3CAC" },
  { type: "video", label: "Video", icon: Video, color: "#FFEB3B" },
  { type: "before_after", label: "Before / After", icon: Columns2, color: "#3CFF9C" },
  { type: "embed", label: "Embed", icon: Globe, color: "#2B86C5" },
  { type: "code", label: "Code", icon: Code, color: "#3CFF9C" },
  { type: "callout", label: "Callout", icon: MessageSquare, color: "#FFEB3B" },
  { type: "quote", label: "Quote", icon: Quote, color: "#FF3CAC" },
  { type: "gif", label: "GIF", icon: Film, color: "#FF3CAC" },
  { type: "pdf", label: "PDF", icon: File, color: "#2B86C5" },
];

const BLOCK_META = Object.fromEntries(BLOCK_TYPES.map((b) => [b.type, b]));

function createEmptyBlock(type) {
  return {
    type,
    title: null,
    text: type === "text" || type === "callout" ? "" : null,
    image_url: null,
    images: [],
    video_url: null,
    video_source: null,
    gif_url: null,
    pdf_url: null,
    embed_url: null,
    embed_zoom: null,
    embed_fit_width: null,
    embed_height: null,
    code: type === "code" ? "" : null,
    code_language: type === "code" ? "csharp" : null,
    before_image: null,
    after_image: null,
    before_label: type === "before_after" ? "Before" : null,
    after_label: type === "before_after" ? "After" : null,
    quote_text: type === "quote" ? "" : null,
    quote_author: null,
    callout_style: type === "callout" ? "info" : null,
    show_in_quick_glance: true,
    before_show_in_quick_glance: true,
    after_show_in_quick_glance: true,
  };
}

function getGalleryUrl(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object") return entry.url || "";
  return "";
}

function getBlockSummary(block) {
  if (block.title) return block.title;
  if (block.type === "video" && block.video_url) return block.video_url;
  if (block.type === "quote" && block.quote_text) return block.quote_text.slice(0, 48);
  if (block.type === "callout" && block.text) return block.text.slice(0, 48);
  if (block.type === "gallery") return `${(block.images || []).length} images`;
  return "";
}

function GalleryEditor({ block, onUpdate, onUploadFile, resolvePreviewUrl }) {
  const multiRef = useRef(null);
  const [uploadError, setUploadError] = useState("");
  const images = Array.isArray(block.images) ? block.images : [];

  const handleMultiUpload = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    setUploadError("");

    const next = [...images];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(`"${file.name}" supera los 95 MB y se omitió.`);
        continue;
      }
      const mediaPath = await onUploadFile(file, "gallery");
      next.push(mediaPath);
    }
    onUpdate({ images: next });
  };

  const moveImage = (from, to) => {
    if (to < 0 || to >= images.length) return;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onUpdate({ images: next });
  };

  const updateImageUrl = (idx, url) => {
    const next = [...images];
    const current = next[idx];
    if (current && typeof current === "object") {
      next[idx] = { ...current, url };
    } else {
      next[idx] = url;
    }
    onUpdate({ images: next });
  };

  const removeImage = (idx) => {
    onUpdate({ images: images.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input
          ref={multiRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleMultiUpload}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => multiRef.current?.click()}
          className="inline-flex items-center gap-1.5 border-2 border-[#FFEB3B] bg-[#FFEB3B]/10 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-[#FFEB3B] hover:bg-[#FFEB3B] hover:text-[#080808] transition-colors"
        >
          <Upload size={13} /> Upload Images
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ images: [...images, ""] })}
          className="inline-flex items-center gap-1.5 border-2 border-white/50 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-white/80 hover:border-white hover:text-white transition-colors"
        >
          <Plus size={13} /> Add URL Slot
        </button>
      </div>

      {uploadError && (
        <p className="font-mono text-[11px] text-[#FF3C3C]">{uploadError}</p>
      )}

      {images.length === 0 ? (
        <p className="font-mono text-xs text-white/40 border-2 border-dashed border-white/20 p-4 text-center">
          No images in this gallery yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {images.map((entry, idx) => {
            const url = getGalleryUrl(entry);
            const preview = url ? resolvePreviewUrl(url) : "";
            return (
              <div key={idx} className="border-2 border-white/30 bg-[#0a0a0a] p-2 space-y-2">
                <div className="flex items-center gap-2">
                  {preview ? (
                    <img
                      src={preview}
                      alt={`Gallery item ${idx + 1}`}
                      className="w-16 h-12 object-cover border border-white/20 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-12 border border-dashed border-white/20 flex items-center justify-center font-mono text-[9px] text-white/30 shrink-0">
                      EMPTY
                    </div>
                  )}
                  <input
                    type="text"
                    value={url}
                    onChange={(e) => updateImageUrl(idx, e.target.value)}
                    placeholder="media/... or https://..."
                    className="flex-1 min-w-0 border border-white/30 bg-black px-2 py-1 font-mono text-[11px] text-white focus:border-[#FFEB3B] focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-white/40">#{idx + 1}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => moveImage(idx, idx - 1)}
                      disabled={idx === 0}
                      className="p-1 border border-white/30 text-white/70 hover:border-white disabled:opacity-30"
                      aria-label="Move image up"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveImage(idx, idx + 1)}
                      disabled={idx === images.length - 1}
                      className="p-1 border border-white/30 text-white/70 hover:border-white disabled:opacity-30"
                      aria-label="Move image down"
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="p-1 border border-[#FF3C3C]/60 text-[#FF3C3C] hover:bg-[#FF3C3C] hover:text-black"
                      aria-label="Remove image"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ContentBlockEditor({ blocks, onChange, onUploadFile, resolvePreviewUrl }) {
  const [collapsed, setCollapsed] = useState({});

  const updateBlock = (index, patch) => {
    const next = blocks.map((b, i) => (i === index ? { ...b, ...patch } : b));
    onChange(next);
  };

  const moveBlock = (from, to) => {
    if (to < 0 || to >= blocks.length) return;
    const next = [...blocks];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  const duplicateBlock = (index) => {
    const copy = JSON.parse(JSON.stringify(blocks[index]));
    const next = [...blocks];
    next.splice(index + 1, 0, copy);
    onChange(next);
  };

  const deleteBlock = (index) => {
    onChange(blocks.filter((_, i) => i !== index));
  };

  const addBlock = (type) => {
    onChange([...blocks, createEmptyBlock(type)]);
  };

  const toggleCollapse = (index) => {
    setCollapsed((prev) => ({ ...prev, [index]: !prev[index] }));
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-heading uppercase font-extrabold text-2xl tracking-tight">
          Content Blocks <span className="text-[#FF3CAC]">({blocks.length})</span>
        </h3>
      </div>

      {blocks.length === 0 ? (
        <div className="border-2 border-dashed border-white/25 p-8 text-center font-mono text-xs uppercase text-white/40">
          No content blocks yet. Add one below.
        </div>
      ) : (
        <div className="space-y-3">
          {blocks.map((block, index) => {
            const meta = BLOCK_META[block.type] || { label: block.type, icon: FileText, color: "#FFFFFF" };
            const Icon = meta.icon;
            const isCollapsed = Boolean(collapsed[index]);
            const summary = getBlockSummary(block);

            return (
              <div key={index} className="border-4 border-white bg-[#111]">
                <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0a0a0a] border-b-2 border-white/20">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(index)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left"
                  >
                    {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                    <span
                      className="inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest shrink-0"
                      style={{ borderColor: meta.color, color: meta.color }}
                    >
                      <Icon size={12} /> {meta.label}
                    </span>
                    <span className="font-mono text-[11px] text-white/50 truncate">
                      #{index + 1}{summary ? ` — ${summary}` : ""}
                    </span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveBlock(index, index - 1)}
                      disabled={index === 0}
                      title="Move up"
                      className="p-1.5 border border-white/30 text-white/70 hover:border-white hover:text-white disabled:opacity-25"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveBlock(index, index + 1)}
                      disabled={index === blocks.length - 1}
                      title="Move down"
                      className="p-1.5 border border-white/30 text-white/70 hover:border-white hover:text-white disabled:opacity-25"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateBlock(index)}
                      title="Duplicate block"
                      className="p-1.5 border border-white/30 text-white/70 hover:border-[#FFEB3B] hover:text-[#FFEB3B]"
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBlock(index)}
                      title="Delete block"
                      className="p-1.5 border border-[#FF3C3C]/60 text-[#FF3C3C] hover:bg-[#FF3C3C] hover:text-black"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="p-4 space-y-4">
                    {block.type !== "quote" && block.type !== "callout" && (
                      <div className="space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                          {block.type === "image" ? "Caption / Title (optional)" : "Title (optional)"}
                        </label>
                        <input
                          type="text"
                          value={block.title || ""}
                          onChange={(e) => updateBlock(index, { title: e.target.value || null })}
                          placeholder="Section heading..."
                          className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-body text-sm text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                        />
                      </div>
                    )}

                    {block.type === "text" && (
                      <div className="space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                          Rich Text
                        </label>
                        <AdminRichTextEditor
                          value={block.text || ""}
                          onChange={(html) => updateBlock(index, { text: html })}
                        />
                      </div>
                    )}

                    {block.type === "image" && (
                      <AdminMediaInput
                        label="Image"
                        value={block.image_url || ""}
                        onChange={(val) => updateBlock(index, { image_url: val || null })}
                        onUploadFile={(file) => onUploadFile(file, `block-${index}-image`)}
                        resolvePreviewUrl={resolvePreviewUrl}
                        accept="image/*"
                      />
                    )}

                    {block.type === "gallery" && (
                      <GalleryEditor
                        block={block}
                        onUpdate={(patch) => updateBlock(index, patch)}
                        onUploadFile={(file, prefix) => onUploadFile(file, `block-${index}-${prefix}`)}
                        resolvePreviewUrl={resolvePreviewUrl}
                      />
                    )}

                    {block.type === "video" && (
                      <AdminMediaInput
                        label="Video URL (YouTube recommended) or Upload MP4"
                        value={block.video_url || ""}
                        onChange={(val) =>
                          updateBlock(index, {
                            video_url: val || null,
                            video_source: val ? (getYouTubeVideoId(val) ? "youtube" : "upload") : null,
                          })
                        }
                        onUploadFile={(file) => onUploadFile(file, `block-${index}-video`)}
                        resolvePreviewUrl={resolvePreviewUrl}
                        accept="video/mp4,video/webm,video/*"
                        placeholder="https://youtu.be/... or media/video.mp4"
                        showPreview={false}
                        hint="Consejo: para vídeos pesados (> 20 MB), súbelos a YouTube (oculto o público) y pega el enlace."
                      />
                    )}

                    {block.type === "before_after" && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-3 border-2 border-white/20 p-3 bg-[#0a0a0a]">
                          <AdminMediaInput
                            label="Before Image"
                            value={block.before_image || ""}
                            onChange={(val) => updateBlock(index, { before_image: val || null })}
                            onUploadFile={(file) => onUploadFile(file, `block-${index}-before`)}
                            resolvePreviewUrl={resolvePreviewUrl}
                            accept="image/*"
                          />
                          <div className="space-y-1">
                            <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                              Before Label
                            </label>
                            <input
                              type="text"
                              value={block.before_label || ""}
                              onChange={(e) => updateBlock(index, { before_label: e.target.value || null })}
                              placeholder="Before"
                              className="w-full border-2 border-white/50 bg-black px-3 py-1.5 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="space-y-3 border-2 border-white/20 p-3 bg-[#0a0a0a]">
                          <AdminMediaInput
                            label="After Image"
                            value={block.after_image || ""}
                            onChange={(val) => updateBlock(index, { after_image: val || null })}
                            onUploadFile={(file) => onUploadFile(file, `block-${index}-after`)}
                            resolvePreviewUrl={resolvePreviewUrl}
                            accept="image/*"
                          />
                          <div className="space-y-1">
                            <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                              After Label
                            </label>
                            <input
                              type="text"
                              value={block.after_label || ""}
                              onChange={(e) => updateBlock(index, { after_label: e.target.value || null })}
                              placeholder="After"
                              className="w-full border-2 border-white/50 bg-black px-3 py-1.5 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {block.type === "embed" && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Embed URL or full iframe snippet
                          </label>
                          <textarea
                            rows={4}
                            value={block.embed_url || ""}
                            onChange={(e) => updateBlock(index, { embed_url: e.target.value || null })}
                            placeholder='https://... or <iframe src="..."></iframe>'
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-2 border-white/20 bg-[#0a0a0a] p-3">
                          <div className="space-y-1">
                            <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                              Zoom Mode
                            </label>
                            <select
                              value={
                                Number(block.embed_fit_width) > 0
                                  ? "fit"
                                  : Number(block.embed_zoom) > 0
                                  ? "fixed"
                                  : "default"
                              }
                              onChange={(e) => {
                                const mode = e.target.value;
                                if (mode === "fit") {
                                  updateBlock(index, {
                                    embed_fit_width: Number(block.embed_fit_width) > 0 ? Number(block.embed_fit_width) : 1560,
                                    embed_zoom: null,
                                  });
                                } else if (mode === "fixed") {
                                  updateBlock(index, {
                                    embed_zoom: Number(block.embed_zoom) > 0 ? Number(block.embed_zoom) : 60,
                                    embed_fit_width: null,
                                  });
                                } else {
                                  updateBlock(index, {
                                    embed_fit_width: null,
                                    embed_zoom: null,
                                  });
                                }
                              }}
                              className="w-full border-2 border-white/50 bg-black px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
                            >
                              <option value="default">Default (100%)</option>
                              <option value="fit">Fit to Width (px)</option>
                              <option value="fixed">Fixed Zoom (%)</option>
                            </select>
                          </div>

                          {Number(block.embed_fit_width) > 0 && (
                            <div className="space-y-1">
                              <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                                Target Width (px)
                              </label>
                              <input
                                type="number"
                                min={600}
                                max={4000}
                                step={20}
                                value={block.embed_fit_width}
                                onChange={(e) =>
                                  updateBlock(index, {
                                    embed_fit_width: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                className="w-full border-2 border-white/50 bg-black px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
                              />
                              <p className="font-mono text-[9px] text-white/40">
                                Auto-scales so the full width fits
                              </p>
                            </div>
                          )}

                          {!(Number(block.embed_fit_width) > 0) && Number(block.embed_zoom) > 0 && (
                            <div className="space-y-1">
                              <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                                Initial Zoom (%)
                              </label>
                              <input
                                type="number"
                                min={25}
                                max={150}
                                step={5}
                                value={block.embed_zoom}
                                onChange={(e) =>
                                  updateBlock(index, {
                                    embed_zoom: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                className="w-full border-2 border-white/50 bg-black px-2.5 py-1.5 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
                              />
                            </div>
                          )}

                          <div className="space-y-1">
                            <label className="block font-mono text-[10px] uppercase tracking-widest text-white/60">
                              Height (px, optional)
                            </label>
                            <input
                              type="number"
                              min={200}
                              max={1600}
                              step={50}
                              value={block.embed_height || ""}
                              onChange={(e) =>
                                updateBlock(index, {
                                  embed_height: e.target.value ? Number(e.target.value) : null,
                                })
                              }
                              placeholder="600"
                              className="w-full border-2 border-white/50 bg-black px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {block.type === "code" && (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Language
                          </label>
                          <select
                            value={block.code_language || "csharp"}
                            onChange={(e) => updateBlock(index, { code_language: e.target.value })}
                            className="border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white focus:border-[#FFEB3B] focus:outline-none"
                          >
                            {Object.entries(LANG_LABELS).map(([key, label]) => (
                              <option key={key} value={key}>{label}</option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Code
                          </label>
                          <textarea
                            rows={10}
                            value={block.code || ""}
                            onChange={(e) => updateBlock(index, { code: e.target.value })}
                            placeholder="// Paste code here..."
                            spellCheck={false}
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === "callout" && (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Style
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {[
                              { id: "info", label: "Info", color: "#FFEB3B" },
                              { id: "warning", label: "Warning", color: "#FF3C3C" },
                              { id: "success", label: "Success", color: "#3CFF9C" },
                            ].map((opt) => {
                              const active = (block.callout_style || "info") === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => updateBlock(index, { callout_style: opt.id })}
                                  className="border-2 px-3 py-1 font-mono text-[11px] uppercase tracking-widest transition-colors"
                                  style={{
                                    borderColor: opt.color,
                                    color: active ? "#080808" : opt.color,
                                    backgroundColor: active ? opt.color : "transparent",
                                  }}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Callout Text
                          </label>
                          <textarea
                            rows={3}
                            value={block.text || ""}
                            onChange={(e) => updateBlock(index, { text: e.target.value })}
                            placeholder="Write a highlighted note..."
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-body text-sm text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === "quote" && (
                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Quote Text
                          </label>
                          <textarea
                            rows={3}
                            value={block.quote_text || ""}
                            onChange={(e) => updateBlock(index, { quote_text: e.target.value })}
                            placeholder="Write the quote..."
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-body text-sm text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
                            Author (optional)
                          </label>
                          <input
                            type="text"
                            value={block.quote_author || ""}
                            onChange={(e) => updateBlock(index, { quote_author: e.target.value || null })}
                            placeholder="Author name"
                            className="w-full border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === "gif" && (
                      <AdminMediaInput
                        label="GIF File or URL"
                        value={block.gif_url || ""}
                        onChange={(val) => updateBlock(index, { gif_url: val || null })}
                        onUploadFile={(file) => onUploadFile(file, `block-${index}-gif`)}
                        resolvePreviewUrl={resolvePreviewUrl}
                        accept="image/gif,image/*"
                      />
                    )}

                    {block.type === "pdf" && (
                      <AdminMediaInput
                        label="PDF File or URL"
                        value={block.pdf_url || ""}
                        onChange={(val) => updateBlock(index, { pdf_url: val || null })}
                        onUploadFile={(file) => onUploadFile(file, `block-${index}-pdf`)}
                        resolvePreviewUrl={resolvePreviewUrl}
                        accept="application/pdf"
                        placeholder="media/doc.pdf or https://..."
                        showPreview={false}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="border-4 border-white/40 bg-[#0a0a0a] p-4 space-y-3">
        <p className="font-mono text-[11px] uppercase tracking-widest text-white/60">
          + Add Content Block
        </p>
        <div className="flex flex-wrap gap-2">
          {BLOCK_TYPES.map(({ type, label, icon: Icon, color }) => (
            <button
              key={type}
              type="button"
              onClick={() => addBlock(type)}
              className="inline-flex items-center gap-1.5 border-2 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider bg-[#111] hover:bg-white hover:text-[#080808] transition-colors"
              style={{ borderColor: color, color }}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
