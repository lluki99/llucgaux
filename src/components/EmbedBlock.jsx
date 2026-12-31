import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, Minus, Plus } from "lucide-react";
import { parseEmbedInput } from "@/lib/embed";
import { getYouTubeVideoId } from "@/lib/video";
import VideoPlayer from "@/components/VideoPlayer";

const isNumeric = (v) => typeof v === "string" && /^\d+$/.test(v.trim());
const MIN_SCALE = 0.25;
const MAX_SCALE = 1.5;
const ZOOM_STEP = 0.1;

export default function EmbedBlock({ url, title, zoom = null, fitWidth = null, height = null }) {
  const parsed = parseEmbedInput(url);
  const viewportRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [manualScale, setManualScale] = useState(null);

  useEffect(() => {
    setManualScale(null);
  }, [url, zoom, fitWidth]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setContainerWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [parsed.type, parsed.src]);

  if (parsed.type === "invalid") {
    return (
      <div className="border-2 border-white/30 p-6 text-center font-mono text-xs uppercase text-white/40">
        {parsed.error}
      </div>
    );
  }

  const isIframeSnippet = parsed.type === "iframe";
  const rawProps = isIframeSnippet ? parsed.props : {};
  const src = isIframeSnippet ? rawProps.src : parsed.src;

  if (getYouTubeVideoId(src)) {
    return <VideoPlayer url={src} className="border-4 border-white" />;
  }

  const w = isIframeSnippet && isNumeric(rawProps.width) ? Number(rawProps.width) : null;
  const h = isIframeSnippet && isNumeric(rawProps.height) ? Number(rawProps.height) : null;
  const explicitHeight = Number(height) > 0 ? Number(height) : null;

  const containerStyle = explicitHeight
    ? { height: explicitHeight }
    : w && h
    ? { aspectRatio: `${w} / ${h}` }
    : { height: h || 600 };

  const numericFitWidth = Number(fitWidth) > 0 ? Number(fitWidth) : null;
  const numericZoom = Number(zoom) > 0 ? Number(zoom) : null;

  let defaultScale = 1;
  if (numericFitWidth && containerWidth > 0) {
    defaultScale = Math.min(1, Math.max(MIN_SCALE, containerWidth / numericFitWidth));
  } else if (numericZoom) {
    defaultScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, numericZoom / 100));
  }

  const activeScale = manualScale ?? defaultScale;
  const isScaled = Math.abs(activeScale - 1) > 0.001;

  const iframeProps = { ...rawProps };
  delete iframeProps.width;
  delete iframeProps.height;

  const iframeStyle = isScaled
    ? {
        width: `${100 / activeScale}%`,
        height: `${100 / activeScale}%`,
        transform: `scale(${activeScale})`,
        transformOrigin: "0 0",
      }
    : {
        width: "100%",
        height: "100%",
      };

  const handleZoomOut = () => {
    setManualScale(Math.max(MIN_SCALE, Math.round((activeScale - ZOOM_STEP) * 100) / 100));
  };

  const handleZoomIn = () => {
    setManualScale(Math.min(MAX_SCALE, Math.round((activeScale + ZOOM_STEP) * 100) / 100));
  };

  const handleZoomReset = () => {
    setManualScale(null);
  };

  return (
    <div className="border-4 border-white">
      {title && <div className="font-mono text-xs uppercase p-2 bg-white/10">{title}</div>}
      <div
        ref={viewportRef}
        className="relative w-full overflow-hidden bg-white/5"
        style={containerStyle}
      >
        <iframe
          {...iframeProps}
          src={src}
          title={iframeProps.title || title || "embedded content"}
          loading={iframeProps.loading || "lazy"}
          referrerPolicy={iframeProps.referrerPolicy || "no-referrer-when-downgrade"}
          allow={iframeProps.allow || "autoplay; encrypted-media; picture-in-picture; fullscreen"}
          allowFullScreen={iframeProps.allowFullScreen !== undefined ? iframeProps.allowFullScreen : true}
          className="block border-0 absolute top-0 left-0"
          style={iframeStyle}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-white/5">
        <div className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-white/60">
          <button
            type="button"
            data-hover
            onClick={handleZoomOut}
            disabled={activeScale <= MIN_SCALE}
            aria-label="Zoom out"
            title="Zoom out"
            className="inline-flex items-center justify-center w-6 h-6 border border-white/25 hover:border-white hover:text-white disabled:opacity-30 transition-colors"
          >
            <Minus size={11} />
          </button>
          <button
            type="button"
            data-hover
            onClick={handleZoomReset}
            title="Reset zoom"
            className="min-w-[44px] h-6 px-1.5 border border-white/25 hover:border-[#FFEB3B] hover:text-[#FFEB3B] transition-colors"
          >
            {Math.round(activeScale * 100)}%
          </button>
          <button
            type="button"
            data-hover
            onClick={handleZoomIn}
            disabled={activeScale >= MAX_SCALE}
            aria-label="Zoom in"
            title="Zoom in"
            className="inline-flex items-center justify-center w-6 h-6 border border-white/25 hover:border-white hover:text-white disabled:opacity-30 transition-colors"
          >
            <Plus size={11} />
          </button>
        </div>

        <a
          href={src}
          target="_blank"
          rel="noopener noreferrer"
          data-hover
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-white/50 hover:text-white"
        >
          Open in new tab <ExternalLink size={11} />
        </a>
      </div>
    </div>
  );
}
