import React, { useRef, useState } from "react";
import { Upload, X, AlertTriangle, FileText, Video } from "lucide-react";
import { MAX_FILE_BYTES, WARN_FILE_BYTES } from "@/lib/adminStorage";

export default function AdminMediaInput({
  label,
  value,
  onChange,
  onUploadFile,
  resolvePreviewUrl,
  accept = "image/*",
  placeholder = "media/file.jpg or https://...",
  showPreview = true,
  hint,
}) {
  const inputRef = useRef(null);
  const [sizeWarning, setSizeWarning] = useState("");
  const [error, setError] = useState("");

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setSizeWarning("");

    if (file.size > MAX_FILE_BYTES) {
      setError(`Archivo demasiado grande (${(file.size / 1024 / 1024).toFixed(1)} MB). GitHub rechaza archivos mayores de 100 MB.`);
      return;
    }
    if (file.size > WARN_FILE_BYTES) {
      setSizeWarning(`Archivo pesado (${(file.size / 1024 / 1024).toFixed(1)} MB). Para vídeos largos es mejor usar YouTube.`);
    }

    try {
      const mediaPath = await onUploadFile(file);
      onChange(mediaPath);
    } catch (err) {
      setError(err?.message || "No se pudo cargar el archivo.");
    }
  };

  const previewUrl = value && resolvePreviewUrl ? resolvePreviewUrl(value) : value;
  const lowerVal = String(value || "").toLowerCase();
  const isPdf = lowerVal.endsWith(".pdf") || accept.includes("pdf");
  const isVideo = lowerVal.endsWith(".mp4") || lowerVal.endsWith(".webm") || lowerVal.includes("youtu") || accept.includes("video");

  return (
    <div className="space-y-2">
      {label && (
        <label className="block font-mono text-[11px] uppercase tracking-widest text-white/70">
          {label}
        </label>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={value || ""}
          onChange={(e) => {
            setError("");
            setSizeWarning("");
            onChange(e.target.value);
          }}
          placeholder={placeholder}
          className="flex-1 min-w-0 border-2 border-white bg-[#0a0a0a] px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#FFEB3B] focus:outline-none"
        />
        <div className="flex gap-2 shrink-0">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 border-2 border-[#FFEB3B] bg-[#FFEB3B]/10 px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-[#FFEB3B] hover:bg-[#FFEB3B] hover:text-[#080808] transition-colors"
          >
            <Upload size={13} /> Upload
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                setError("");
                setSizeWarning("");
                onChange("");
              }}
              aria-label="Clear media"
              className="inline-flex items-center justify-center border-2 border-white/40 px-2.5 py-2 text-white/60 hover:border-[#FF3C3C] hover:text-[#FF3C3C] transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {hint && <p className="font-mono text-[10px] text-white/40">{hint}</p>}

      {error && (
        <div className="flex items-start gap-2 border-2 border-[#FF3C3C] bg-[#FF3C3C]/10 px-3 py-2 font-mono text-[11px] text-[#FF3C3C]">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {sizeWarning && !error && (
        <div className="flex items-start gap-2 border-2 border-[#FFEB3B] bg-[#FFEB3B]/10 px-3 py-2 font-mono text-[11px] text-[#FFEB3B]">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>{sizeWarning}</span>
        </div>
      )}

      {showPreview && value && previewUrl && (
        <div className="border-2 border-white/30 bg-[#111] p-2">
          {isPdf ? (
            <div className="flex items-center gap-2 font-mono text-xs text-white/70">
              <FileText size={14} className="text-[#FF3CAC]" />
              <span className="truncate">{value}</span>
            </div>
          ) : isVideo ? (
            <div className="flex items-center gap-2 font-mono text-xs text-white/70">
              <Video size={14} className="text-[#FFEB3B]" />
              <span className="truncate">{value}</span>
            </div>
          ) : (
            <img
              src={previewUrl}
              alt={label || "Preview"}
              className="max-h-40 w-auto object-contain border border-white/20"
            />
          )}
        </div>
      )}
    </div>
  );
}
