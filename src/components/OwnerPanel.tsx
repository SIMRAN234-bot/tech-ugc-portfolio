import { useState, useRef } from "react";
import {
  X,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Download,
  Upload,
  Copy,
  Check,
  RotateCcw,
  KeyRound,
  Sparkles,
  Film,
  Image as ImageIcon,
} from "lucide-react";
import type {
  PortfolioData,
  MediaSlot,
  ReelItem,
  ServiceItem,
} from "@/data/defaultPortfolio";
import {
  saveMediaBlob,
  deleteMediaBlob,
  clearAllMediaBlobs,
  loginToServer,
  changePasscodeOnServer,
} from "@/lib/storage";
import { useResolvedMediaUrl } from "@/components/MediaSlotView";
import { cn } from "@/lib/utils";

// ─── Owner Unlock Modal ───────────────────────────────────────────────────────

interface OwnerLoginModalProps {
  open: boolean;
  onClose: () => void;
  onUnlock: () => void;
}

export function OwnerLoginModal({ open, onClose, onUnlock }: OwnerLoginModalProps) {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    setError("");
    const ok = await loginToServer(passcode);
    setChecking(false);
    if (ok) {
      setPasscode("");
      onUnlock();
      onClose();
    } else {
      setError("Incorrect owner passcode. Try again.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Owner sign in"
    >
      <div className="w-full max-w-sm rounded-[28px] border-2 border-butter bg-[#121216] p-6 text-white shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cherry text-white">
            <Lock className="h-5 w-5" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 className="mt-4 font-serif text-3xl text-white">Owner Access</h2>
        <p className="mt-1 text-sm text-white/65">
          Visitors stay locked in read-only mode. Enter your private passcode to edit text, globe images, reels, videos, and sections.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-butter">
              Passcode
            </label>
            <input
              type="password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter owner passcode"
              autoFocus
              className="w-full rounded-xl border border-white/20 bg-black/60 px-4 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-butter focus:outline-none"
            />
          </div>

          {error && <p className="text-xs font-medium text-cherry-glow">{error}</p>}

          <button
            type="submit"
            disabled={checking || !passcode.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-cherry px-5 py-2.5 text-sm font-bold text-white transition hover:bg-cherry-dark disabled:opacity-50"
          >
            <Unlock className="h-4 w-4" />
            {checking ? "Checking..." : "Unlock Owner Studio"}
          </button>
        </form>

        <p className="mt-4 text-[11px] text-white/45">
          Authentication is verified strictly on the backend server.
        </p>
      </div>
    </div>
  );
}

// ─── Reusable Helpers ─────────────────────────────────────────────────────────

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
        {label}
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink focus:border-cherry focus:outline-none"
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
        {label}
      </span>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink focus:border-cherry focus:outline-none"
      />
    </label>
  );
}

function SphereThumb({
  slot,
  onDelete,
}: {
  slot: MediaSlot;
  onDelete: () => void;
}) {
  const src = useResolvedMediaUrl(slot);
  return (
    <div className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-ink/20 bg-[#121216]">
      {src ? (
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-white/40">
          <ImageIcon className="h-4 w-4" />
        </div>
      )}
      <button
        type="button"
        onClick={onDelete}
        title="Remove image"
        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-cherry text-white shadow hover:bg-cherry-dark"
      >
        <Trash2 className="h-3 w-3" />
      </button>
    </div>
  );
}

function MediaSlotEditor({
  label,
  accept,
  slot,
  kind,
  onChange,
}: {
  label: string;
  accept: string;
  slot: MediaSlot;
  kind: "video" | "image";
  onChange: (next: MediaSlot) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      if (slot.fileKey) await deleteMediaBlob(slot.fileKey);
      const fileKey = await saveMediaBlob(file);
      onChange({ url: "", fileKey, fileName: file.name });
    } catch {
      alert("Could not save file locally. Try a smaller file or paste a direct URL.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleClear = async () => {
    if (slot.fileKey) await deleteMediaBlob(slot.fileKey);
    onChange({ url: "", fileKey: "", fileName: "" });
  };

  return (
    <div className="space-y-2 rounded-xl border border-ink/15 bg-butter-soft p-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink">
          {kind === "video" ? (
            <Film className="h-3.5 w-3.5 text-cherry" />
          ) : (
            <ImageIcon className="h-3.5 w-3.5 text-cherry" />
          )}
          {label}
        </span>
        {(slot.url || slot.fileKey) && (
          <button
            type="button"
            onClick={handleClear}
            className="text-[11px] font-semibold text-cherry hover:underline"
          >
            Remove
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ink bg-white px-3 py-1.5 text-xs font-bold text-ink hover:bg-butter"
        >
          <Upload className="h-3.5 w-3.5" />
          {busy ? "Saving..." : "Upload"}
        </button>
        <input
          type="text"
          value={slot.url}
          onChange={(e) => onChange({ url: e.target.value, fileKey: "", fileName: "" })}
          placeholder={`Or paste ${kind} URL`}
          className="min-w-0 flex-1 rounded-lg border border-ink/20 bg-white px-2.5 py-1.5 text-xs text-ink focus:border-cherry focus:outline-none"
        />
      </div>

      {slot.fileKey && (
        <p className="text-[11px] font-medium text-emerald-700">
          Saved locally: {slot.fileName || "Uploaded file"}
        </p>
      )}
    </div>
  );
}

// ─── Full Owner Editor Drawer (Complete CRUD) ─────────────────────────────────

export type EditorTab =
  | "brand"
  | "hero"
  | "sphere"
  | "liquid"
  | "about"
  | "reels"
  | "services"
  | "process"
  | "contact"
  | "security";

interface OwnerDrawerProps {
  open: boolean;
  tab: EditorTab;
  focusReelId?: string | null;
  onTabChange: (tab: EditorTab) => void;
  onClose: () => void;
  data: PortfolioData;
  onChange: (next: PortfolioData) => void;
  onReset: () => void;
  onLock: () => void;
}

const TABS: Array<{ id: EditorTab; label: string }> = [
  { id: "brand", label: "Brand" },
  { id: "hero", label: "Hero" },
  { id: "sphere", label: "Globe Images" },
  { id: "liquid", label: "Liquid Text" },
  { id: "about", label: "About" },
  { id: "reels", label: "Reels & Videos" },
  { id: "services", label: "Services" },
  { id: "process", label: "Process" },
  { id: "contact", label: "Contact" },
  { id: "security", label: "Share & Lock" },
];

export function OwnerDrawer({
  open,
  tab,
  focusReelId,
  onTabChange,
  onClose,
  data,
  onChange,
  onReset,
  onLock,
}: OwnerDrawerProps) {
  const [copiedViewer, setCopiedViewer] = useState(false);
  const [copiedOwner, setCopiedOwner] = useState(false);
  const [newPass, setNewPass] = useState("");
  const [passMsg, setPassMsg] = useState("");
  const [sphereUrlInput, setSphereUrlInput] = useState("");
  const [uploadingSphere, setUploadingSphere] = useState(false);
  const sphereFileRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const update = <K extends keyof PortfolioData>(key: K, value: PortfolioData[K]) => {
    onChange({ ...data, [key]: value });
  };

  const baseUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : "";
  const viewerUrl = baseUrl;
  const ownerUrl = `${baseUrl}?owner=1`;

  const copyText = async (text: string, which: "viewer" | "owner") => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    if (which === "viewer") {
      setCopiedViewer(true);
      setTimeout(() => setCopiedViewer(false), 1800);
    } else {
      setCopiedOwner(true);
      setTimeout(() => setCopiedOwner(false), 1800);
    }
  };

  const handleSphereMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingSphere(true);
    try {
      const added: MediaSlot[] = [];
      for (const file of files) {
        const fileKey = await saveMediaBlob(file);
        added.push({ url: "", fileKey, fileName: file.name });
      }
      update("sphereImages", [...data.sphereImages, ...added]);
    } catch {
      alert("Could not save one or more images locally. Try smaller image files.");
    } finally {
      setUploadingSphere(false);
      if (sphereFileRef.current) sphereFileRef.current.value = "";
    }
  };

  const handleAddSphereUrl = () => {
    const trimmed = sphereUrlInput.trim();
    if (!trimmed) return;
    update("sphereImages", [...data.sphereImages, { url: trimmed, fileKey: "" }]);
    setSphereUrlInput("");
  };

  const handleDeleteSphereImage = async (idx: number) => {
    const slot = data.sphereImages[idx];
    if (slot?.fileKey) await deleteMediaBlob(slot.fileKey);
    update(
      "sphereImages",
      data.sphereImages.filter((_, i) => i !== idx),
    );
  };

  const handleClearAllSphereImages = async () => {
    if (!confirm("Remove all images from the Globe Sphere?")) return;
    for (const slot of data.sphereImages) {
      if (slot.fileKey) await deleteMediaBlob(slot.fileKey);
    }
    update("sphereImages", []);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "portfolio-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PortfolioData;
        onChange({ ...data, ...parsed });
        alert("Portfolio imported successfully!");
      } catch {
        alert("Invalid JSON file.");
      }
    };
    reader.readAsText(file);
    if (importRef.current) importRef.current.value = "";
  };

  const handleSavePasscode = async () => {
    if (newPass.trim().length < 4) {
      setPassMsg("Choose at least 4 characters.");
      return;
    }
    const ok = await changePasscodeOnServer(newPass.trim());
    setNewPass("");
    setPassMsg(ok ? "Owner passcode updated on server!" : "Connect backend server to change passcode.");
    setTimeout(() => setPassMsg(""), 2500);
  };

  const handleFullReset = async () => {
    if (!confirm("Reset all copy and remove uploaded local media back to defaults?")) return;
    await clearAllMediaBlobs();
    onReset();
  };

  return (
    <div className="fixed inset-0 z-[95] flex justify-end bg-black/50 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-xl flex-col border-l-2 border-ink bg-white text-ink shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b-2 border-ink bg-butter px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-cherry text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <h2 className="font-serif text-2xl leading-none">Owner Studio</h2>
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Full add / edit / delete access. Changes auto-save; viewers stay locked.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="rounded-full border border-ink bg-white p-2 text-ink transition hover:border-cherry hover:bg-cherry hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Wrapped Tabs (no clipping) */}
        <div className="flex flex-wrap gap-1.5 border-b border-ink/15 bg-butter-soft px-4 py-2.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onTabChange(t.id)}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-bold transition",
                tab === t.id
                  ? "bg-ink text-butter"
                  : "border border-ink/15 bg-white text-ink hover:bg-butter/60",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {tab === "brand" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Brand Name" value={data.brandName} onChange={(v) => update("brandName", v)} />
                <TextField label="Accent Suffix" value={data.brandSuffix} onChange={(v) => update("brandSuffix", v)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Social Handle" value={data.creatorHandle} onChange={(v) => update("creatorHandle", v)} />
                <TextField label="Copyright Year" value={data.year} onChange={(v) => update("year", v)} />
              </div>
              <TextField label="Nav CTA Button Label" value={data.navCtaLabel} onChange={(v) => update("navCtaLabel", v)} />
              <TextField label="Footer Tagline" value={data.footerTagline} onChange={(v) => update("footerTagline", v)} />
              <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-ink/15 bg-butter-soft px-4 py-3">
                <div>
                  <span className="block text-sm font-bold text-ink">Glass Shatter CTA Effect</span>
                  <span className="block text-xs text-ink-muted">Cracks & shatters the hero when visitors click the main CTA</span>
                </div>
                <input
                  type="checkbox"
                  checked={data.glassShatterEnabled}
                  onChange={(e) => update("glassShatterEnabled", e.target.checked)}
                  className="h-5 w-5 accent-cherry"
                />
              </label>
            </div>
          )}

          {tab === "hero" && (
            <div className="space-y-4">
              <TextField label="Top Pill Badge" value={data.heroBadge} onChange={(v) => update("heroBadge", v)} />
              <TextField label="Headline Line 1" value={data.heroTitleLine1} onChange={(v) => update("heroTitleLine1", v)} />
              <TextField label="Headline Cherry Italic Accent" value={data.heroTitleAccent} onChange={(v) => update("heroTitleAccent", v)} />
              <TextField label="Headline Line 2" value={data.heroTitleLine2} onChange={(v) => update("heroTitleLine2", v)} />
              <TextAreaField label="Hero Intro Paragraph" value={data.heroSubtitle} onChange={(v) => update("heroSubtitle", v)} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Primary CTA (Shatter Trigger)" value={data.heroPrimaryCta} onChange={(v) => update("heroPrimaryCta", v)} />
                <TextField label="Secondary CTA" value={data.heroSecondaryCta} onChange={(v) => update("heroSecondaryCta", v)} />
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-cherry">
                    Hero Stats ({data.stats.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => update("stats", [...data.stats, { id: `st-${Date.now()}`, value: "100%", label: "New stat" }])}
                    className="inline-flex items-center gap-1 rounded-full bg-cherry px-3 py-1 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add stat
                  </button>
                </div>
                {data.stats.map((st, idx) => (
                  <div key={st.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={st.value}
                      onChange={(e) => {
                        const next = [...data.stats];
                        next[idx] = { ...st, value: e.target.value };
                        update("stats", next);
                      }}
                      className="w-24 rounded-lg border border-ink/20 px-3 py-1.5 text-sm font-bold"
                    />
                    <input
                      type="text"
                      value={st.label}
                      onChange={(e) => {
                        const next = [...data.stats];
                        next[idx] = { ...st, label: e.target.value };
                        update("stats", next);
                      }}
                      className="flex-1 rounded-lg border border-ink/20 px-3 py-1.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => update("stats", data.stats.filter((s) => s.id !== st.id))}
                      className="rounded-lg p-1.5 text-cherry hover:bg-cherry-soft"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "sphere" && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-ink bg-butter p-4 space-y-2">
                <h3 className="text-sm font-extrabold">3D Hero Globe Sphere Images</h3>
                <p className="text-xs text-ink-muted">
                  Upload multiple photos at once or add direct URLs. They automatically wrap across all 56 panels on the interactive spinning sphere in the Hero.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <input
                    ref={sphereFileRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleSphereMultiUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => sphereFileRef.current?.click()}
                    disabled={uploadingSphere}
                    className="inline-flex items-center gap-1.5 rounded-full bg-cherry px-4 py-2 text-xs font-bold text-white hover:bg-cherry-dark"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingSphere ? "Uploading..." : "Upload Images (Multi)"}
                  </button>
                  {data.sphereImages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAllSphereImages}
                      className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-white px-4 py-2 text-xs font-bold text-cherry hover:bg-cherry hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear All
                    </button>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={sphereUrlInput}
                  onChange={(e) => setSphereUrlInput(e.target.value)}
                  placeholder="Or paste an image URL and click Add"
                  className="flex-1 rounded-xl border border-ink/20 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddSphereUrl}
                  className="rounded-xl bg-ink px-4 py-2 text-xs font-bold text-butter hover:bg-cherry hover:text-white"
                >
                  Add URL
                </button>
              </div>

              {data.sphereImages.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-ink/20 bg-butter-soft p-8 text-center text-xs text-ink-muted">
                  No images uploaded yet. Empty cherry/yellow placeholder tiles show on the sphere until you upload your images.
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-2.5">
                  {data.sphereImages.map((slot, idx) => (
                    <SphereThumb
                      key={`${slot.fileKey || slot.url}-${idx}`}
                      slot={slot}
                      onDelete={() => handleDeleteSphereImage(idx)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "liquid" && (
            <div className="space-y-4">
              <TextField
                label="Liquid Text Word(s)"
                value={data.liquidTextWord}
                onChange={(v) => update("liquidTextWord", v)}
                placeholder="TECH UGC"
              />
              <TextField
                label="Small Caption Below"
                value={data.liquidTextCaption}
                onChange={(v) => update("liquidTextCaption", v)}
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Ink Color
                  </span>
                  <input
                    type="color"
                    value={data.liquidTextColor}
                    onChange={(e) => update("liquidTextColor", e.target.value)}
                    className="h-10 w-full cursor-pointer rounded-xl border border-ink/20 p-1"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Pulled Accent Tint
                  </span>
                  <input
                    type="color"
                    value={data.liquidTextAccent}
                    onChange={(e) => update("liquidTextAccent", e.target.value)}
                    className="h-10 w-full cursor-pointer rounded-xl border border-ink/20 p-1"
                  />
                </label>
              </div>
              <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-ink/15 bg-butter-soft px-4 py-3">
                <div>
                  <span className="block text-sm font-bold text-ink">Autoplay Gentle Drift</span>
                  <span className="block text-xs text-ink-muted">Keeps a soft liquid bead drifting when idle</span>
                </div>
                <input
                  type="checkbox"
                  checked={data.liquidTextAutoplay}
                  onChange={(e) => update("liquidTextAutoplay", e.target.checked)}
                  className="h-5 w-5 accent-cherry"
                />
              </label>
            </div>
          )}

          {tab === "about" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Section Title Start" value={data.aboutTitleStart} onChange={(v) => update("aboutTitleStart", v)} />
                <TextField label="Cherry Italic Accent" value={data.aboutTitleAccent} onChange={(v) => update("aboutTitleAccent", v)} />
              </div>
              <TextAreaField label="About Description" value={data.aboutSubtitle} onChange={(v) => update("aboutSubtitle", v)} />
              <MediaSlotEditor label="Creator Photo (Optional)" accept="image/*" kind="image" slot={data.aboutPhoto} onChange={(aboutPhoto) => update("aboutPhoto", aboutPhoto)} />
              <TextAreaField
                label="Niche Chips (comma-separated)"
                value={data.nicheTags.join(", ")}
                onChange={(v) => update("nicheTags", v.split(",").map((s) => s.trim()).filter(Boolean))}
                rows={2}
              />

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-cherry">
                    Approach Cards ({data.approachCards.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => update("approachCards", [...data.approachCards, { id: `ap-${Date.now()}`, title: "New highlight", description: "Describe what makes your videos work." }])}
                    className="inline-flex items-center gap-1 rounded-full bg-cherry px-3 py-1 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add card
                  </button>
                </div>
                {data.approachCards.map((card, idx) => (
                  <div key={card.id} className="space-y-2 rounded-2xl border border-ink/15 bg-butter-soft p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Card #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => update("approachCards", data.approachCards.filter((c) => c.id !== card.id))}
                        className="rounded p-1 text-cherry hover:bg-cherry-soft"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <TextField
                      label="Title"
                      value={card.title}
                      onChange={(v) => {
                        const next = [...data.approachCards];
                        next[idx] = { ...card, title: v };
                        update("approachCards", next);
                      }}
                    />
                    <TextAreaField
                      label="Description"
                      value={card.description}
                      rows={2}
                      onChange={(v) => {
                        const next = [...data.approachCards];
                        next[idx] = { ...card, description: v };
                        update("approachCards", next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "reels" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Section Title Start" value={data.workTitleStart} onChange={(v) => update("workTitleStart", v)} />
                <TextField label="Cherry Italic Accent" value={data.workTitleAccent} onChange={(v) => update("workTitleAccent", v)} />
              </div>
              <TextAreaField label="Section Subtitle" value={data.workSubtitle} rows={2} onChange={(v) => update("workSubtitle", v)} />
              <TextAreaField
                label="Filter Tabs (comma-separated, include 'All')"
                value={data.filterCategories.join(", ")}
                rows={2}
                onChange={(v) => update("filterCategories", v.split(",").map((s) => s.trim()).filter(Boolean))}
              />

              <div className="flex items-center justify-between pt-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-cherry">
                  Reel Cards ({data.reels.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const newReel: ReelItem = {
                      id: `r-${Date.now()}`,
                      title: "New reel sample",
                      niche: data.filterCategories[1] || "AI Tools",
                      format: "Talking Head",
                      duration: "0:30",
                      video: { url: "", fileKey: "" },
                      poster: { url: "", fileKey: "" },
                    };
                    update("reels", [newReel, ...data.reels]);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-cherry px-3 py-1.5 text-xs font-bold text-white hover:bg-cherry-dark"
                >
                  <Plus className="h-3.5 w-3.5" /> Add reel
                </button>
              </div>

              <div className="space-y-3">
                {data.reels.map((reel, idx) => (
                  <div
                    key={reel.id}
                    className={cn(
                      "space-y-3 rounded-2xl border p-3.5 transition",
                      focusReelId === reel.id ? "border-2 border-cherry bg-cherry-soft/30" : "border-ink/15 bg-white",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        #{idx + 1} · {reel.title}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (reel.video.fileKey) await deleteMediaBlob(reel.video.fileKey);
                          if (reel.poster.fileKey) await deleteMediaBlob(reel.poster.fileKey);
                          update("reels", data.reels.filter((r) => r.id !== reel.id));
                        }}
                        className="rounded-lg p-1.5 text-cherry hover:bg-cherry-soft"
                        title="Delete reel"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <TextField
                      label="Reel Title"
                      value={reel.title}
                      onChange={(v) => {
                        const next = [...data.reels];
                        next[idx] = { ...reel, title: v };
                        update("reels", next);
                      }}
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <TextField
                        label="Category"
                        value={reel.niche}
                        onChange={(v) => {
                          const next = [...data.reels];
                          next[idx] = { ...reel, niche: v };
                          update("reels", next);
                        }}
                      />
                      <TextField
                        label="Format"
                        value={reel.format}
                        onChange={(v) => {
                          const next = [...data.reels];
                          next[idx] = { ...reel, format: v };
                          update("reels", next);
                        }}
                      />
                      <TextField
                        label="Length"
                        value={reel.duration}
                        onChange={(v) => {
                          const next = [...data.reels];
                          next[idx] = { ...reel, duration: v };
                          update("reels", next);
                        }}
                      />
                    </div>
                    <MediaSlotEditor
                      label="Video File / URL"
                      accept="video/*"
                      kind="video"
                      slot={reel.video}
                      onChange={(video) => {
                        const next = [...data.reels];
                        next[idx] = { ...reel, video };
                        update("reels", next);
                      }}
                    />
                    <MediaSlotEditor
                      label="Poster / Cover Image"
                      accept="image/*"
                      kind="image"
                      slot={reel.poster}
                      onChange={(poster) => {
                        const next = [...data.reels];
                        next[idx] = { ...reel, poster };
                        update("reels", next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "services" && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <TextField label="Section Title Start" value={data.servicesTitleStart} onChange={(v) => update("servicesTitleStart", v)} />
                <TextField label="Cherry Italic Accent" value={data.servicesTitleAccent} onChange={(v) => update("servicesTitleAccent", v)} />
              </div>
              <TextAreaField label="Services Subtitle" value={data.servicesSubtitle} rows={2} onChange={(v) => update("servicesSubtitle", v)} />
              <TextAreaField
                label="Formats List (comma-separated)"
                value={data.formatsList.join(", ")}
                rows={2}
                onChange={(v) => update("formatsList", v.split(",").map((s) => s.trim()).filter(Boolean))}
              />
              <div className="flex items-center justify-between pt-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-cherry">
                  Services ({data.services.length})
                </h3>
                <button
                  type="button"
                  onClick={() => update("services", [...data.services, { id: `sv-${Date.now()}`, title: "New Service", description: "Describe this deliverable.", icon: "sparkles" }])}
                  className="inline-flex items-center gap-1 rounded-full bg-cherry px-3 py-1 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add service
                </button>
              </div>
              <div className="space-y-3">
                {data.services.map((sv, idx) => (
                  <div key={sv.id} className="space-y-2 rounded-2xl border border-ink/15 bg-butter-soft p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Service #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => update("services", data.services.filter((s) => s.id !== sv.id))}
                        className="rounded p-1 text-cherry hover:bg-cherry-soft"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <TextField
                        label="Service Title"
                        value={sv.title}
                        onChange={(v) => {
                          const next = [...data.services];
                          next[idx] = { ...sv, title: v };
                          update("services", next);
                        }}
                      />
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">Icon</span>
                        <select
                          value={sv.icon}
                          onChange={(e) => {
                            const next = [...data.services];
                            next[idx] = { ...sv, icon: e.target.value as ServiceItem["icon"] };
                            update("services", next);
                          }}
                          className="w-full rounded-xl border border-ink/20 bg-white px-3 py-2 text-sm text-ink"
                        >
                          <option value="video">Video</option>
                          <option value="zap">Zap</option>
                          <option value="layers">Layers</option>
                          <option value="smartphone">Smartphone</option>
                          <option value="sparkles">Sparkles</option>
                          <option value="folder">Folder</option>
                        </select>
                      </label>
                    </div>
                    <TextAreaField
                      label="Description"
                      value={sv.description}
                      rows={2}
                      onChange={(v) => {
                        const next = [...data.services];
                        next[idx] = { ...sv, description: v };
                        update("services", next);
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "process" && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <TextField label="Start" value={data.processTitleStart} onChange={(v) => update("processTitleStart", v)} />
                <TextField label="Wavy Underline" value={data.processTitleHighlight} onChange={(v) => update("processTitleHighlight", v)} />
                <TextField label="End" value={data.processTitleEnd} onChange={(v) => update("processTitleEnd", v)} />
              </div>
              <div className="flex items-center justify-between pt-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-cherry">
                  Steps ({data.processSteps.length})
                </h3>
                <button
                  type="button"
                  onClick={() => update("processSteps", [...data.processSteps, { id: `pr-${Date.now()}`, title: "New Step", description: "Describe this step." }])}
                  className="inline-flex items-center gap-1 rounded-full bg-cherry px-3 py-1 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add step
                </button>
              </div>
              {data.processSteps.map((step, idx) => (
                <div key={step.id} className="space-y-2 rounded-2xl border border-ink/15 bg-butter-soft p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Step {idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => update("processSteps", data.processSteps.filter((p) => p.id !== step.id))}
                      className="rounded p-1 text-cherry hover:bg-cherry-soft"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <TextField
                    label="Title"
                    value={step.title}
                    onChange={(v) => {
                      const next = [...data.processSteps];
                      next[idx] = { ...step, title: v };
                      update("processSteps", next);
                    }}
                  />
                  <TextAreaField
                    label="Description"
                    value={step.description}
                    rows={2}
                    onChange={(v) => {
                      const next = [...data.processSteps];
                      next[idx] = { ...step, description: v };
                      update("processSteps", next);
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {tab === "contact" && (
            <div className="space-y-4">
              <TextField label="Headline Start" value={data.contactTitleStart} onChange={(v) => update("contactTitleStart", v)} />
              <TextField label="Light Yellow Italic Accent" value={data.contactTitleAccent} onChange={(v) => update("contactTitleAccent", v)} />
              <TextAreaField label="Contact Subtitle" value={data.contactSubtitle} rows={3} onChange={(v) => update("contactSubtitle", v)} />
              <div className="flex items-center justify-between pt-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-cherry">
                  Contact Buttons ({data.contactActions.length})
                </h3>
                <button
                  type="button"
                  onClick={() => update("contactActions", [...data.contactActions, { id: `ct-${Date.now()}`, label: "New link", sublabel: "@handle", url: "https://" }])}
                  className="inline-flex items-center gap-1 rounded-full bg-cherry px-3 py-1 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add button
                </button>
              </div>
              {data.contactActions.map((act, idx) => (
                <div key={act.id} className="space-y-2 rounded-2xl border border-ink/15 bg-butter-soft p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Button #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => update("contactActions", data.contactActions.filter((a) => a.id !== act.id))}
                      className="rounded p-1 text-cherry hover:bg-cherry-soft"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <TextField
                    label="Button Label"
                    value={act.label}
                    onChange={(v) => {
                      const next = [...data.contactActions];
                      next[idx] = { ...act, label: v };
                      update("contactActions", next);
                    }}
                  />
                  <TextField
                    label="Sublabel (Handle / Email)"
                    value={act.sublabel}
                    onChange={(v) => {
                      const next = [...data.contactActions];
                      next[idx] = { ...act, sublabel: v };
                      update("contactActions", next);
                    }}
                  />
                  <TextField
                    label="Link URL"
                    value={act.url}
                    onChange={(v) => {
                      const next = [...data.contactActions];
                      next[idx] = { ...act, url: v };
                      update("contactActions", next);
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {tab === "security" && (
            <div className="space-y-4">
              <div className="space-y-3 rounded-2xl border-2 border-ink bg-butter p-4">
                <h3 className="text-sm font-extrabold">Shareable Links</h3>
                <p className="text-xs text-ink-muted">
                  Send the clean Viewer Link to brands — no edit tools appear. Keep the Owner Link private for yourself.
                </p>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => copyText(viewerUrl, "viewer")}
                    className="flex w-full items-center justify-between rounded-xl border border-ink bg-white px-3.5 py-2.5 text-xs font-bold transition hover:bg-ink hover:text-white"
                  >
                    <span className="truncate pr-2">Viewer Link: {viewerUrl}</span>
                    {copiedViewer ? <Check className="h-4 w-4 shrink-0 text-emerald-600" /> : <Copy className="h-4 w-4 shrink-0" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(ownerUrl, "owner")}
                    className="flex w-full items-center justify-between rounded-xl border border-cherry bg-cherry-soft px-3.5 py-2.5 text-xs font-bold text-cherry-dark transition hover:bg-cherry hover:text-white"
                  >
                    <span className="truncate pr-2">Owner Link: {ownerUrl}</span>
                    {copiedOwner ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
                  </button>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-ink/15 bg-white p-4">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
                  <KeyRound className="h-4 w-4 text-cherry" /> Change Owner Passcode
                </h3>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="New passcode (4+ chars)"
                    className="flex-1 rounded-xl border border-ink/20 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleSavePasscode}
                    className="rounded-xl bg-ink px-4 py-2 text-xs font-bold text-butter transition hover:bg-cherry hover:text-white"
                  >
                    Update
                  </button>
                </div>
                {passMsg && <p className="text-xs font-semibold text-emerald-700">{passMsg}</p>}
              </div>

              <div className="space-y-3 rounded-2xl border border-ink/15 bg-white p-4">
                <h3 className="text-sm font-extrabold">Backup & Publish JSON</h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-white px-4 py-2 text-xs font-bold hover:bg-butter"
                  >
                    <Download className="h-3.5 w-3.5" /> Export JSON
                  </button>
                  <input ref={importRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
                  <button
                    type="button"
                    onClick={() => importRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-white px-4 py-2 text-xs font-bold hover:bg-butter"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleFullReset}
                    className="inline-flex items-center gap-1.5 rounded-full border border-cherry/40 bg-cherry-soft px-4 py-2 text-xs font-bold text-cherry hover:bg-cherry hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset All
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div className="flex items-center justify-between border-t-2 border-ink bg-butter-soft px-5 py-3">
          <button
            type="button"
            onClick={onLock}
            className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-white px-4 py-2 text-xs font-bold text-ink transition hover:border-cherry hover:bg-cherry hover:text-white"
          >
            <Lock className="h-3.5 w-3.5" /> Lock & Preview Viewer
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-ink px-5 py-2 text-xs font-bold text-butter transition hover:bg-cherry hover:text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
