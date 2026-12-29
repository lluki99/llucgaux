import React from "react";
import { Play, Download } from "lucide-react";
import StaticSection from "@/components/StaticSection";
import RichTextBlock from "@/components/RichTextBlock";
import VideoPlayer from "@/components/VideoPlayer";
import ContentBlockRenderer from "@/components/ContentBlockRenderer";
import { resolveProjectForPreview } from "@/lib/adminStorage";
import { toArray } from "@/lib/utils";

export default function AdminProjectPreview({ project, pendingMedia, mode, githubConfig }) {
  const preview = resolveProjectForPreview(project, pendingMedia, mode, githubConfig);
  if (!preview) return null;

  const hasAdditionalContent = Boolean(
    preview.video_url ||
    (preview.content_blocks || []).length ||
    (preview.screenshots || []).length,
  );

  return (
    <div className="border-4 border-[#FF3CAC] bg-[#080808] p-4 md:p-8 space-y-6">
      <div className="flex items-center justify-between border-b-2 border-white/20 pb-3">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[#FF3CAC]">
          Live Preview
        </span>
        <span className="font-mono text-[10px] uppercase text-white/40">
          {preview.is_published === false ? "Draft (hidden from portfolio)" : "Published"}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[300px_1fr] gap-8 items-start">
        <div className="space-y-6 min-w-0">
          <div className="space-y-4">
            <h1 className="font-heading uppercase font-extrabold text-4xl md:text-5xl leading-none tracking-tight">
              {preview.title || "Untitled Project"}
            </h1>
            <div className="border-4 border-white p-4 space-y-3 font-mono text-xs uppercase">
              <div className="flex justify-between gap-2">
                <span className="text-white/50">Genre</span>
                <span className="text-[#FFEB3B] text-right">{toArray(preview.genre).join(", ") || "—"}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-white/50">Year</span>
                <span className="text-[#FFEB3B]">{preview.year || "—"}</span>
              </div>
              {preview.engine && (
                <div className="flex justify-between gap-2">
                  <span className="text-white/50">Engine</span>
                  <span className="text-[#FFEB3B] text-right">{preview.engine}</span>
                </div>
              )}
              <div>
                <span className="text-white/50 block mb-1">My Roles</span>
                <div className="flex flex-wrap gap-1">
                  {(preview.my_roles || []).length > 0 ? (
                    preview.my_roles.map((role) => (
                      <span key={role} className="border border-[#FF3CAC] text-[#FF3CAC] px-2 py-0.5">
                        {role}
                      </span>
                    ))
                  ) : (
                    <span className="text-white/30">—</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {preview.short_summary && (
            <StaticSection title="Short Summary">
              <RichTextBlock html={preview.short_summary} />
            </StaticSection>
          )}
          {(preview.contributions || preview.description) && (
            <StaticSection title="Contribution Breakdown">
              <RichTextBlock html={preview.contributions || preview.description} />
            </StaticSection>
          )}

          {(preview.play_link || preview.download_link) && (
            <div className="inline-flex items-center gap-2 border-4 border-[#FF3CAC] bg-[#FF3CAC] text-black font-heading uppercase text-lg px-5 py-2.5">
              {preview.play_link ? <Play size={18} /> : <Download size={18} />}
              {preview.play_link ? "Play Project" : "Download"}
            </div>
          )}
        </div>

        <div className="space-y-10 min-w-0">
          {!hasAdditionalContent && preview.cover_image && (
            <figure>
              <img
                src={preview.cover_image}
                alt={`${preview.title || "Project"} cover`}
                className="w-full border-4 border-white"
              />
              <figcaption className="mt-2 font-mono text-xs uppercase text-white/50">
                Project cover
              </figcaption>
            </figure>
          )}

          {preview.video_url && <VideoPlayer url={preview.video_url} />}

          {(preview.content_blocks || []).map((block, idx) => (
            <div key={idx}>
              <ContentBlockRenderer block={block} />
            </div>
          ))}

          {(preview.screenshots || []).map((src, idx) => (
            <img
              key={`legacy-${idx}`}
              src={src}
              alt={`${preview.title || "Project"} screenshot ${idx + 1}`}
              className="w-full border-4 border-white"
            />
          ))}

          {!hasAdditionalContent && !preview.cover_image && (
            <div className="border-4 border-white/30 p-8 text-center font-mono text-xs uppercase text-white/50">
              No additional project media available.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
