import { useEffect, useState } from "react";
import { Film, Image as ImageIcon, Play, Pause, Upload } from "lucide-react";
import type { MediaSlot } from "@/data/defaultPortfolio";
import { getMediaObjectUrl } from "@/lib/storage";
import { cn } from "@/lib/utils";

/** Hook that resolves a MediaSlot into a playable/displayable src string */
export function useResolvedMediaUrl(slot: MediaSlot | undefined): string {
  const [resolved, setResolved] = useState<string>("");

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    async function run() {
      if (!slot) {
        if (active) setResolved("");
        return;
      }
      if (slot.fileKey) {
        const url = await getMediaObjectUrl(slot.fileKey);
        if (!active) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (url) {
          objectUrl = url;
          setResolved(url);
          return;
        }
      }
      if (active) setResolved(slot.url || "");
    }

    run();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [slot?.url, slot?.fileKey]);

  return resolved;
}

interface ReelMediaFrameProps {
  title: string;
  video: MediaSlot;
  poster: MediaSlot;
  duration?: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
  isOwner: boolean;
  onQuickEdit?: () => void;
  compact?: boolean;
  className?: string;
}

export function ReelMediaFrame({
  title,
  video,
  poster,
  duration,
  isPlaying,
  onTogglePlay,
  isOwner,
  onQuickEdit,
  compact = false,
  className,
}: ReelMediaFrameProps) {
  const videoSrc = useResolvedMediaUrl(video);
  const posterSrc = useResolvedMediaUrl(poster);
  const hasVideo = Boolean(videoSrc);
  const hasPoster = Boolean(posterSrc);

  return (
    <div
      className={cn(
        "relative w-full aspect-[9/16] overflow-hidden rounded-[18px] bg-[#121216] border border-white/10 group select-none",
        className,
      )}
    >
      {hasVideo ? (
        <video
          src={videoSrc}
          poster={posterSrc || undefined}
          playsInline
          loop
          controls={false}
          className="h-full w-full object-cover"
          ref={(el) => {
            if (!el) return;
            if (isPlaying) {
              el.play().catch(() => {});
            } else {
              el.pause();
            }
          }}
        />
      ) : hasPoster ? (
        <img
          src={posterSrc}
          alt={title}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center px-3 text-center bg-[radial-gradient(circle_at_50%_20%,rgba(210,4,45,0.22),transparent_65%),linear-gradient(180deg,#18181f_0%,#0b0b0d_100%)]">
          <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl border border-butter/30 bg-butter/10 text-butter">
            <Film className="h-5 w-5" />
          </div>
          <span
            className={cn(
              "font-semibold tracking-tight text-white/90",
              compact ? "text-[11px]" : "text-xs",
            )}
          >
            {compact ? "9:16 Slot" : "9:16 Video Slot"}
          </span>
          {!compact && (
            <span className="mt-1 text-[11px] text-white/45">
              {isOwner ? "Click Edit to upload" : "Media coming soon"}
            </span>
          )}
        </div>
      )}

      {/* Duration badge */}
      {duration && (
        <span className="pointer-events-none absolute right-2.5 top-2.5 z-10 rounded-full bg-black/75 px-2.5 py-0.5 text-[11px] font-semibold text-butter backdrop-blur-sm border border-white/10">
          {duration}
        </span>
      )}

      {/* Inline play/pause overlay button when video is present */}
      {hasVideo && (
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? `Pause ${title}` : `Play ${title}`}
          className={cn(
            "absolute inset-0 z-10 flex items-center justify-center transition-opacity duration-200",
            isPlaying ? "opacity-0 hover:opacity-100 bg-black/20" : "opacity-100 bg-black/15",
          )}
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-cherry shadow-xl transition-transform duration-200 group-hover:scale-105">
            {isPlaying ? (
              <Pause className="h-6 w-6 fill-cherry" />
            ) : (
              <Play className="h-6 w-6 fill-cherry ml-0.5" />
            )}
          </span>
        </button>
      )}

      {/* Owner quick edit media button (hidden completely from viewers!) */}
      {isOwner && onQuickEdit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickEdit();
          }}
          className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-center justify-center gap-1.5 rounded-full bg-butter px-3 py-1.5 text-[11px] font-bold text-ink shadow-md border border-ink/80 transition hover:bg-white"
        >
          <Upload className="h-3.5 w-3.5" />
          {hasVideo || hasPoster ? "Replace media" : "Add video / cover"}
        </button>
      )}
    </div>
  );
}

interface ImageSlotViewProps {
  slot: MediaSlot;
  alt: string;
  isOwner: boolean;
  onQuickEdit?: () => void;
  className?: string;
}

export function ImageSlotView({
  slot,
  alt,
  isOwner,
  onQuickEdit,
  className,
}: ImageSlotViewProps) {
  const imgSrc = useResolvedMediaUrl(slot);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[22px] border-2 border-ink bg-[#121216]",
        className,
      )}
    >
      {imgSrc ? (
        <img src={imgSrc} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full min-h-[180px] w-full flex-col items-center justify-center gap-2 p-4 text-center bg-[radial-gradient(circle_at_30%_20%,rgba(255,244,184,0.16),transparent_60%),linear-gradient(160deg,#1c1c23_0%,#0b0b0d_100%)]">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cherry/50 bg-cherry/15 text-butter">
            <ImageIcon className="h-5 w-5" />
          </div>
          <span className="text-xs font-semibold text-white/85">Creator Photo Slot</span>
          <span className="text-[11px] text-white/45">
            {isOwner ? "Upload your portrait" : "Space reserved for photo"}
          </span>
        </div>
      )}

      {isOwner && onQuickEdit && (
        <button
          type="button"
          onClick={onQuickEdit}
          className="absolute bottom-3 left-3 right-3 flex items-center justify-center gap-1.5 rounded-full bg-butter px-3 py-1.5 text-xs font-bold text-ink border border-ink shadow hover:bg-white transition"
        >
          <Upload className="h-3.5 w-3.5" />
          {imgSrc ? "Replace photo" : "Add photo"}
        </button>
      )}
    </div>
  );
}
