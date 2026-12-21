import { useState, useEffect, useRef, useMemo } from "react";
import {
  Video,
  Zap,
  Sparkles,
  Smartphone,
  Layers,
  Folder,
  ArrowUpRight,
  Lock,
  Pencil,
  RotateCcw,
} from "lucide-react";
import KineticGrid from "@/components/ui/kinetic-grid";
import GlobeImageSphere from "@/components/ui/globe-image-sphere";
import LiquidText from "@/components/ui/liquid-text";
import {
  type MediaSlot,
  type PortfolioData,
  type ServiceItem,
} from "@/data/defaultPortfolio";
import {
  loadPortfolioData,
  savePortfolioData,
  resetPortfolioData,
  isOwnerSessionUnlocked,
  setOwnerSessionUnlocked,
  getMediaObjectUrl,
} from "@/lib/storage";
import { ReelMediaFrame, ImageSlotView } from "@/components/MediaSlotView";
import {
  OwnerLoginModal,
  OwnerDrawer,
  type EditorTab,
} from "@/components/OwnerPanel";
import { cn } from "@/lib/utils";

function ServiceIcon({ icon, className }: { icon: ServiceItem["icon"]; className?: string }) {
  switch (icon) {
    case "video":
      return <Video className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "layers":
      return <Layers className={className} />;
    case "smartphone":
      return <Smartphone className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "folder":
      return <Folder className={className} />;
    default:
      return <Video className={className} />;
  }
}

function useResolvedMediaList(slots: MediaSlot[]): string[] {
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const created: string[] = [];

    async function run() {
      const results: string[] = [];
      for (const slot of slots) {
        if (slot.fileKey) {
          const u = await getMediaObjectUrl(slot.fileKey);
          if (u) {
            created.push(u);
            results.push(u);
          }
        } else if (slot.url) {
          results.push(slot.url);
        }
      }
      if (active) setUrls(results);
    }

    run();
    return () => {
      active = false;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [slots]);

  return urls;
}

export function PortfolioApp() {
  const [data, setData] = useState<PortfolioData>(() => loadPortfolioData());
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [playingId, setPlayingId] = useState<string | null>(null);

  const [isOwner, setIsOwner] = useState<boolean>(() => isOwnerSessionUnlocked());
  const [loginOpen, setLoginOpen] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<EditorTab>("sphere");
  const [focusReelId, setFocusReelId] = useState<string | null>(null);

  const heroSectionRef = useRef<HTMLElement>(null);
  const resolvedSphereImages = useResolvedMediaList(data.sphereImages);

  useEffect(() => {
    savePortfolioData(data);
  }, [data]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("owner") === "1" && !isOwnerSessionUnlocked()) {
      setLoginOpen(true);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "e") {
        e.preventDefault();
        if (isOwnerSessionUnlocked()) {
          setDrawerOpen((prev) => !prev);
        } else {
          setLoginOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredReels = useMemo(() => {
    if (activeFilter === "All") return data.reels;
    return data.reels.filter(
      (r) => r.niche.toLowerCase() === activeFilter.toLowerCase(),
    );
  }, [data.reels, activeFilter]);

  const handleTogglePlay = (id: string) => {
    setPlayingId((prev) => (prev === id ? null : id));
  };

  const handleScrollToWork = (e: React.MouseEvent<HTMLButtonElement | HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.querySelector("#work");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      window.history.pushState(null, "", "#work");
    } catch {
      window.location.hash = "#work";
    }
  };

  const handleUnlock = () => {
    setOwnerSessionUnlocked(true);
    setIsOwner(true);
    setDrawerOpen(true);
  };

  const handleLock = () => {
    setOwnerSessionUnlocked(false);
    setIsOwner(false);
    setDrawerOpen(false);
  };

  const openEditor = (tab: EditorTab, reelId?: string) => {
    setDrawerTab(tab);
    setFocusReelId(reelId || null);
    setDrawerOpen(true);
  };

  const handleReset = () => {
    const fresh = resetPortfolioData();
    setData(fresh);
    setActiveFilter("All");
  };

  return (
    <KineticGrid globalColor="monochrome">
      {/* ── 1. Sticky Top Navigation ────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 w-full border-b border-white/15 bg-black/95">
        <nav className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-3.5 sm:px-8">
          <a
            href="#top"
            className="flex items-baseline text-xl font-extrabold tracking-tight text-white"
          >
            {data.brandName}
            <span className="font-serif text-2xl font-normal italic text-cherry-glow">
              {data.brandSuffix}
            </span>
          </a>

          <div className="flex items-center gap-6">
            <a href="#work" className="hidden text-sm font-semibold text-white/80 transition hover:text-butter sm:inline">
              Work
            </a>
            <a href="#services" className="hidden text-sm font-semibold text-white/80 transition hover:text-butter sm:inline">
              Services
            </a>
            <a href="#process" className="hidden text-sm font-semibold text-white/80 transition hover:text-butter sm:inline">
              Process
            </a>
            <a
              href="#contact"
              className="inline-flex items-center rounded-full bg-cherry px-5 py-2 text-sm font-bold text-white shadow-lg shadow-cherry/25 transition hover:-translate-y-0.5 hover:bg-cherry-dark"
            >
              {data.navCtaLabel}
            </a>
          </div>
        </nav>
      </header>

      <main>
        {/* ── 2. Hero Section over Kinetic Grid with 3D Globe Image Sphere ──── */}
        <section
          id="top"
          ref={heroSectionRef}
          className="relative overflow-x-clip px-5 pb-16 pt-12 sm:px-8 sm:pb-20 sm:pt-16"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(210,4,45,0.22)_0%,rgba(255,244,184,0.08)_45%,transparent_72%)] blur-2xl"
          />

          <div className="relative mx-auto grid max-w-[1240px] items-center gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-6">
            {/* Left Copy Column */}
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-butter/40 bg-black px-4 py-1.5 text-xs font-bold tracking-wide text-butter">
                <span className="h-2 w-2 rounded-full bg-cherry-glow" />
                {data.heroBadge}
              </span>

              <h1 className="mt-6 font-serif text-[clamp(52px,7vw,92px)] leading-[0.95] tracking-tight text-white">
                {data.heroTitleLine1}
                <br />
                <span className="italic text-cherry-glow">
                  {data.heroTitleAccent}
                </span>
                <br />
                {data.heroTitleLine2}
              </h1>

              <p className="mt-6 max-w-lg text-base leading-relaxed text-white/75 sm:text-lg">
                {data.heroSubtitle}
              </p>

              {/* CTA Pair (clean smooth scroll — glass effect removed) */}
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={handleScrollToWork}
                  className="inline-flex items-center gap-2 rounded-full bg-cherry px-7 py-3.5 text-sm font-bold text-white shadow-xl shadow-cherry/30 transition hover:-translate-y-0.5 hover:bg-cherry-dark sm:text-base"
                >
                  {data.heroPrimaryCta}
                  <ArrowUpRight className="h-4 w-4" />
                </button>
                <a
                  href="#contact"
                  className="inline-flex items-center rounded-full border-2 border-butter bg-transparent px-7 py-3 text-sm font-bold text-butter transition hover:-translate-y-0.5 hover:bg-butter hover:text-ink sm:text-base"
                >
                  {data.heroSecondaryCta}
                </a>
              </div>

              {/* Inline Stats Row */}
              <div className="mt-10 flex flex-wrap gap-8 border-t border-white/15 pt-7 sm:gap-12">
                {data.stats.map((st) => (
                  <div key={st.id}>
                    <div className="font-serif text-4xl leading-none text-butter sm:text-5xl">
                      {st.value}
                    </div>
                    <div className="mt-1.5 text-xs font-semibold uppercase tracking-wider text-white/60">
                      {st.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Interactive 3D Globe Image Sphere */}
            <GlobeImageSphere
              images={resolvedSphereImages}
              isOwner={isOwner}
              onManageImages={() => openEditor("sphere")}
            />
          </div>
        </section>

        {/* ── 3. Interactive Liquid Text Band (transparent over black grid) ── */}
        <section
          aria-label={data.liquidTextWord}
          className="relative z-10 w-full overflow-hidden border-y border-white/15 bg-transparent px-5 py-8 sm:px-8 sm:py-10"
        >
          <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-center">
            <LiquidText
              text={data.liquidTextWord}
              tone="dark"
              color={data.liquidTextColor}
              highlight="#FFFFFF"
              accentColor={data.liquidTextAccent}
              autoplay={data.liquidTextAutoplay}
              fontSize={210}
              fontWeight={800}
              className="w-full max-w-5xl"
            />
            <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
              <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-butter/65">
                {data.liquidTextCaption}
              </span>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => openEditor("liquid")}
                  className="inline-flex items-center gap-1 rounded-full bg-butter px-3 py-0.5 text-[11px] font-bold text-ink hover:bg-white"
                >
                  <Pencil className="h-3 w-3 text-cherry" /> Edit text
                </button>
              )}
            </div>
          </div>
        </section>

        {/* ── 4. About / Content Philosophy (transparent over black grid) ───── */}
        <section id="about" className="relative z-10 border-b border-white/15 bg-transparent px-5 py-20 text-white sm:px-8 sm:py-24">
          <div className="mx-auto grid max-w-[1240px] gap-12 lg:grid-cols-[1fr_1.2fr] lg:items-start">
            <div className="space-y-6">
              <h2 className="font-serif text-5xl leading-[1.02] tracking-tight text-white sm:text-6xl">
                {data.aboutTitleStart}{" "}
                <span className="italic text-cherry-glow">{data.aboutTitleAccent}</span>
              </h2>
              <p className="max-w-md text-base leading-relaxed text-white/75">
                {data.aboutSubtitle}
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                {data.nicheTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-butter/50 bg-black px-4 py-1.5 text-xs font-bold text-butter"
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <ImageSlotView
                slot={data.aboutPhoto}
                alt={`${data.brandName} portrait`}
                isOwner={isOwner}
                onQuickEdit={() => openEditor("about")}
                className="aspect-[4/3] max-w-xs border-butter/60"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              {data.approachCards.map((card) => (
                <article
                  key={card.id}
                  className="rounded-[24px] border-2 border-butter bg-butter-soft p-6 text-ink transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#D2042D]"
                >
                  <h3 className="font-serif text-3xl leading-tight text-cherry">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                    {card.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── 5. Portfolio / Filterable 9:16 Reels Grid (over black grid) ────── */}
        <section
          id="work"
          className="relative z-10 border-b border-white/15 bg-transparent px-5 py-20 text-white sm:px-8 sm:py-24"
        >
          <div className="mx-auto max-w-[1240px]">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="font-serif text-5xl leading-none tracking-tight text-white sm:text-6xl">
                  {data.workTitleStart}{" "}
                  <span className="italic text-butter">{data.workTitleAccent}</span>
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/70 sm:text-base">
                  {data.workSubtitle}
                </p>
              </div>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => openEditor("reels")}
                  className="inline-flex w-fit items-center gap-1.5 rounded-full border-2 border-butter bg-butter px-4 py-2 text-xs font-bold text-ink transition hover:bg-white"
                >
                  <Pencil className="h-3.5 w-3.5" /> Manage Reels
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Filter reels by niche"
              className="mt-8 flex flex-wrap gap-2.5"
            >
              {data.filterCategories.map((cat) => {
                const active = activeFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveFilter(cat);
                      setPlayingId(null);
                    }}
                    className={cn(
                      "rounded-full border-2 px-4 py-2 text-xs font-bold transition sm:text-sm",
                      active
                        ? "border-butter bg-butter text-ink"
                        : "border-white/30 bg-black text-white hover:border-cherry hover:bg-cherry",
                    )}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {filteredReels.map((reel) => (
                <article
                  key={reel.id}
                  className="flex flex-col rounded-[26px] border-2 border-white/15 bg-white p-3.5 text-ink shadow-[5px_5px_0_#D2042D] transition hover:-translate-y-1"
                >
                  <ReelMediaFrame
                    title={reel.title}
                    video={reel.video}
                    poster={reel.poster}
                    duration={reel.duration}
                    isPlaying={playingId === reel.id}
                    onTogglePlay={() => handleTogglePlay(reel.id)}
                    isOwner={isOwner}
                    onQuickEdit={() => openEditor("reels", reel.id)}
                  />
                  <h3 className="mt-3.5 px-1 text-base font-bold leading-snug text-ink">
                    {reel.title}
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 px-1 pb-1">
                    <span className="rounded-full bg-cherry px-3 py-1 text-[11px] font-bold text-white">
                      {reel.niche}
                    </span>
                    <span className="rounded-full border border-ink/30 bg-butter-soft px-3 py-1 text-[11px] font-semibold text-ink">
                      {reel.format}
                    </span>
                  </div>
                </article>
              ))}
            </div>

            {filteredReels.length === 0 && (
              <div className="mt-10 rounded-3xl border-2 border-dashed border-white/30 bg-black p-10 text-center">
                <p className="text-sm font-semibold text-white/75">
                  No reels in this category yet.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveFilter("All")}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-butter px-4 py-2 text-xs font-bold text-ink"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Show all reels
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ── 6. Services & Formats (transparent over black grid) ────────────── */}
        <section id="services" className="relative z-10 border-b border-white/15 bg-transparent px-5 py-20 text-white sm:px-8 sm:py-24">
          <div className="mx-auto max-w-[1240px]">
            <h2 className="font-serif text-5xl leading-none tracking-tight text-white sm:text-6xl">
              {data.servicesTitleStart}{" "}
              <span className="italic text-cherry-glow">{data.servicesTitleAccent}</span>
            </h2>
            <p className="mt-3 max-w-xl text-base text-white/70">
              {data.servicesSubtitle}
            </p>

            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.services.map((sv, idx) => {
                const isEven = idx % 2 === 1;
                return (
                  <article
                    key={sv.id}
                    className="rounded-[24px] border-2 border-white/20 bg-white p-6 text-ink transition hover:-translate-y-0.5 hover:bg-butter-soft"
                  >
                    <div
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-2xl border border-ink",
                        isEven ? "bg-butter text-ink" : "bg-cherry-soft text-cherry",
                      )}
                    >
                      <ServiceIcon icon={sv.icon} className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 text-lg font-extrabold tracking-tight text-ink">
                      {sv.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {sv.description}
                    </p>
                  </article>
                );
              })}
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-2.5">
              <span className="mr-2 text-xs font-extrabold uppercase tracking-wider text-butter">
                {data.formatsLabel}:
              </span>
              {data.formatsList.map((fmt) => (
                <span
                  key={fmt}
                  className="rounded-full border-[1.5px] border-dashed border-cherry-glow bg-black px-4 py-1.5 text-xs font-bold text-butter"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── 7. Process (transparent over black grid) ───────────────────────── */}
        <section
          id="process"
          className="relative z-10 border-b border-white/15 bg-transparent px-5 py-20 text-white sm:px-8 sm:py-24"
        >
          <div className="mx-auto max-w-[1240px]">
            <h2 className="font-serif text-5xl leading-tight tracking-tight sm:text-6xl">
              {data.processTitleStart}{" "}
              <span className="wavy-cherry italic text-butter">
                {data.processTitleHighlight}
              </span>{" "}
              {data.processTitleEnd}
            </h2>

            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {data.processSteps.map((step, idx) => (
                <li
                  key={step.id}
                  className="rounded-[22px] border border-butter/35 bg-white p-5 text-ink shadow-xl transition hover:-translate-y-1 hover:border-cherry"
                >
                  <div className="font-serif text-5xl leading-none text-cherry">
                    {idx + 1}
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── 8. Contact CTA Banner (Cherry Card over black grid) ────────────── */}
        <section id="contact" className="relative z-10 bg-transparent px-5 py-16 sm:px-8 sm:py-20">
          <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[36px] border-2 border-butter bg-cherry px-6 py-12 text-white shadow-[8px_8px_0_#FFF4B8] sm:px-12 sm:py-16">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-butter/20"
            />
            <div className="relative grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
              <div>
                <h2 className="font-serif text-5xl leading-[1.02] tracking-tight sm:text-6xl">
                  {data.contactTitleStart}{" "}
                  <span className="italic text-butter">
                    {data.contactTitleAccent}
                  </span>
                </h2>
                <p className="mt-4 max-w-lg text-sm leading-relaxed text-white/90 sm:text-base">
                  {data.contactSubtitle}
                </p>
              </div>
              <div className="flex flex-col gap-3.5">
                {data.contactActions.map((act) => {
                  const copyValue = (act.sublabel || act.url || "").replace(/^mailto:/i, "").replace(/^tel:/i, "").trim();
                  return (
                    <div key={act.id} className="flex items-stretch gap-2">
                      <a
                        href={act.url}
                        target={act.url.startsWith("mailto:") ? undefined : "_blank"}
                        rel={act.url.startsWith("mailto:") ? undefined : "noreferrer"}
                        className="flex min-h-[64px] flex-1 items-center justify-between gap-4 rounded-[18px] border-2 border-ink bg-white px-5 py-3 text-ink transition hover:-translate-y-0.5 hover:bg-butter"
                      >
                        <span className="text-sm font-extrabold sm:text-base">
                          {act.label}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted sm:text-sm">
                          {act.sublabel}
                          <ArrowUpRight className="h-4 w-4 text-cherry" />
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(copyValue)}
                        title={`Copy ${copyValue}`}
                        className="rounded-[16px] border-2 border-ink bg-butter px-4 text-xs font-extrabold text-ink transition hover:-translate-y-0.5 hover:bg-white"
                      >
                        Copy
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── 9. Minimalist Footer ────────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-white/15 bg-transparent px-5 py-8 text-white/65 sm:px-8">
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-3 text-xs sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <p className="text-center sm:text-left">
              © {data.year} {data.brandName}
              {data.brandSuffix} · {data.footerTagline} · {data.creatorHandle}
            </p>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(data.creatorHandle)}
              className="rounded-full border border-butter/40 bg-black px-2.5 py-0.5 text-[11px] font-bold text-butter hover:bg-butter hover:text-ink"
            >
              Copy {data.creatorHandle}
            </button>
          </div>

          <button
            type="button"
            onClick={() => (isOwner ? setDrawerOpen(true) : setLoginOpen(true))}
            aria-label={isOwner ? "Open Owner Studio" : "Owner login"}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 px-3.5 py-1.5 text-[11px] font-semibold text-white/65 transition hover:border-butter hover:text-butter"
          >
            <Lock className="h-3 w-3" />
            {isOwner ? "Owner Studio" : "Owner Login"}
          </button>
        </div>
      </footer>

      {/* Floating Owner Studio Button — rendered ONLY when owner is unlocked */}
      {isOwner && !drawerOpen && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2">
          <button
            type="button"
            onClick={() => openEditor("sphere")}
            className="inline-flex items-center gap-2 rounded-full border-2 border-ink bg-butter px-5 py-2.5 text-xs font-extrabold text-ink shadow-2xl transition hover:-translate-y-0.5 hover:bg-white sm:text-sm"
          >
            <Pencil className="h-4 w-4 text-cherry" />
            Edit Portfolio
          </button>
        </div>
      )}

      <OwnerLoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onUnlock={handleUnlock}
      />

      {isOwner && (
        <OwnerDrawer
          open={drawerOpen}
          tab={drawerTab}
          focusReelId={focusReelId}
          onTabChange={setDrawerTab}
          onClose={() => setDrawerOpen(false)}
          data={data}
          onChange={setData}
          onReset={handleReset}
          onLock={handleLock}
        />
      )}
    </KineticGrid>
  );
}
