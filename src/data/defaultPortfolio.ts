export interface MediaSlot {
  /** Direct external URL (e.g., https://.../video.mp4 or image URL) */
  url: string;
  /** Key in IndexedDB when owner uploads a local file */
  fileKey: string;
  /** Original file name for display in owner mode */
  fileName?: string;
}

export interface StatItem {
  id: string;
  value: string;
  label: string;
}

export interface ApproachCard {
  id: string;
  title: string;
  description: string;
}

export interface ReelItem {
  id: string;
  title: string;
  niche: string;
  format: string;
  duration: string;
  video: MediaSlot;
  poster: MediaSlot;
}

export interface ServiceItem {
  id: string;
  title: string;
  description: string;
  icon: "video" | "zap" | "sparkles" | "smartphone" | "layers" | "folder";
}

export interface ProcessStep {
  id: string;
  title: string;
  description: string;
}

export interface ContactAction {
  id: string;
  label: string;
  sublabel: string;
  url: string;
}

export interface PortfolioData {
  brandName: string;
  brandSuffix: string;
  creatorHandle: string;
  year: string;
  footerTagline: string;
  glassShatterEnabled: boolean;

  navCtaLabel: string;

  heroBadge: string;
  heroTitleLine1: string;
  heroTitleAccent: string;
  heroTitleLine2: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  stats: StatItem[];
  /** Owner-uploaded images displayed across the interactive 3D Globe Image Sphere in the Hero */
  sphereImages: MediaSlot[];

  /** Interactive Liquid Text band replacing the old horizontal scrolling marquee */
  liquidTextWord: string;
  liquidTextCaption: string;
  liquidTextColor: string;
  liquidTextAccent: string;
  liquidTextAutoplay: boolean;

  aboutTitleStart: string;
  aboutTitleAccent: string;
  aboutSubtitle: string;
  aboutPhoto: MediaSlot;
  nicheTags: string[];
  approachCards: ApproachCard[];

  workTitleStart: string;
  workTitleAccent: string;
  workSubtitle: string;
  filterCategories: string[];
  reels: ReelItem[];

  servicesTitleStart: string;
  servicesTitleAccent: string;
  servicesSubtitle: string;
  services: ServiceItem[];
  formatsLabel: string;
  formatsList: string[];

  processTitleStart: string;
  processTitleHighlight: string;
  processTitleEnd: string;
  processSteps: ProcessStep[];

  contactTitleStart: string;
  contactTitleAccent: string;
  contactSubtitle: string;
  contactActions: ContactAction[];
}

export const emptySlot = (): MediaSlot => ({ url: "", fileKey: "", fileName: "" });

export const DEFAULT_PORTFOLIO_DATA: PortfolioData = {
  brandName: "YourBrand",
  brandSuffix: ".ugc",
  creatorHandle: "@yourhandle",
  year: "2026",
  footerTagline: "Tech & AI Short-Form Creator",
  glassShatterEnabled: false,

  navCtaLabel: "Book a shoot",

  heroBadge: "Tech & AI UGC Creator",
  heroTitleLine1: "Tech videos",
  heroTitleAccent: "people watch",
  heroTitleLine2: "till the end.",
  heroSubtitle:
    "I craft crisp, honest vertical videos for software, gadgets, and AI apps — built to blend right into the feed while moving real clicks and downloads.",
  heroPrimaryCta: "Explore my reels",
  heroSecondaryCta: "Let's collaborate",
  stats: [
    { id: "st-1", value: "10+", label: "Sample reels" },
    { id: "st-2", value: "2.4K", label: "Audience reach" },
    { id: "st-3", value: "6", label: "Core formats" },
  ],
  sphereImages: [],

  liquidTextWord: "TECH UGC",
  liquidTextCaption: "Drag across the word to pull liquid ink",
  liquidTextColor: "#FFF4B8",
  liquidTextAccent: "#D2042D",
  liquidTextAutoplay: true,

  aboutTitleStart: "Why brands pick",
  aboutTitleAccent: "this creative style",
  aboutSubtitle:
    "Viewers skip polished commercials in half a second. I film sharp, conversational demos from a real user perspective so your product clicks immediately across TikTok, Reels, and Shorts.",
  aboutPhoto: emptySlot(),
  nicheTags: [
    "AI Tools",
    "Mobile Apps",
    "Productivity",
    "Study Tech",
    "Wearables & Gear",
    "Digital Wellness",
  ],
  approachCards: [
    {
      id: "ap-1",
      title: "Scroll-stopping openers",
      description:
        "Visual pattern interrupts and curiosity-first lines engineered for the crucial first two seconds.",
    },
    {
      id: "ap-2",
      title: "Crystal-clear product demos",
      description:
        "Clean screen recordings, overhead desk shots, and natural walkthroughs that show value without fluff.",
    },
    {
      id: "ap-3",
      title: "Made to feel native",
      description:
        "Edited with modern pacing, subtle captions, and creator-first framing so it never triggers ad blindness.",
    },
    {
      id: "ap-4",
      title: "Built for action",
      description:
        "Every script lands on a smooth next step — app installs, waitlist signups, saves, or promo redemptions.",
    },
  ],

  workTitleStart: "Selected",
  workTitleAccent: "reel samples",
  workSubtitle:
    "Filter by product category or tap any vertical frame to preview with audio. Upload your own clips and cover images anytime from Owner Studio.",
  filterCategories: [
    "All",
    "AI Tools",
    "Productivity",
    "Study Tech",
    "Consumer Apps",
    "Wellness",
  ],
  reels: [
    {
      id: "r-1",
      title: "30-second AI workflow breakdown",
      niche: "AI Tools",
      format: "POV Screen Demo",
      duration: "0:32",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-2",
      title: "Prompt hack that saved an hour",
      niche: "AI Tools",
      format: "Talking Head + Demo",
      duration: "0:28",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-3",
      title: "Morning planning stack setup",
      niche: "Productivity",
      format: "Desk Overhead",
      duration: "0:41",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-4",
      title: "Why I ditched sticky notes",
      niche: "Productivity",
      format: "Problem / Solution",
      duration: "0:24",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-5",
      title: "Exam prep app speed test",
      niche: "Study Tech",
      format: "Tablet Walkthrough",
      duration: "0:37",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-6",
      title: "Good vs better note-taking flow",
      niche: "Study Tech",
      format: "Side-by-Side",
      duration: "0:35",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-7",
      title: "First impressions unboxing clip",
      niche: "Consumer Apps",
      format: "Handheld Review",
      duration: "0:29",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-8",
      title: "3 hidden features worth trying",
      niche: "Consumer Apps",
      format: "Fast Listicle",
      duration: "0:19",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-9",
      title: "Screen-time reset routine",
      niche: "Wellness",
      format: "Day-in-the-Life",
      duration: "0:44",
      video: emptySlot(),
      poster: emptySlot(),
    },
    {
      id: "r-10",
      title: "Honest weekly habit app check-in",
      niche: "Wellness",
      format: "Voiceover + B-Roll",
      duration: "0:31",
      video: emptySlot(),
      poster: emptySlot(),
    },
  ],

  servicesTitleStart: "What we can",
  servicesTitleAccent: "build together",
  servicesSubtitle:
    "Flexible short-form packages tailored for launch campaigns, paid media testing, and always-on social feeds.",
  services: [
    {
      id: "sv-1",
      title: "Organic Short-Form UGC",
      description:
        "Natural, story-driven vertical clips crafted for TikTok, Instagram Reels, and YouTube Shorts.",
      icon: "video",
    },
    {
      id: "sv-2",
      title: "Paid Social Ad Creatives",
      description:
        "Performance-minded edits structured with crisp hooks, proof moments, and clear conversion cues.",
      icon: "zap",
    },
    {
      id: "sv-3",
      title: "Hook & Angle Packs",
      description:
        "Multiple alternate opening hooks and endings paired with a core video so your media team can A/B test fast.",
      icon: "layers",
    },
    {
      id: "sv-4",
      title: "App & SaaS Walkthroughs",
      description:
        "Clean mobile or desktop screen recordings paired with tight voiceovers that simplify complex features.",
      icon: "smartphone",
    },
    {
      id: "sv-5",
      title: "Usage & Whitelisting",
      description:
        "Extended paid usage rights and creator handle licensing when a winning ad is ready to scale.",
      icon: "sparkles",
    },
    {
      id: "sv-6",
      title: "Raw Footage Vault",
      description:
        "Unedited B-roll, alternate takes, and clean screen captures delivered neatly for your in-house editors.",
      icon: "folder",
    },
  ],
  formatsLabel: "Formats filmed",
  formatsList: [
    "POV Screen Demos",
    "Talking Head Reviews",
    "Problem-to-Solution",
    "Side-by-Side Comparisons",
    "Rapid Listicles",
    "Voiceover + B-Roll",
  ],

  processTitleStart: "How a",
  processTitleHighlight: "smooth shoot",
  processTitleEnd: "runs",
  processSteps: [
    {
      id: "pr-1",
      title: "Creative brief",
      description: "Share your product link, goal, key features, and target audience.",
    },
    {
      id: "pr-2",
      title: "Hooks & script",
      description: "I pitch punchy angles and a concise talking-point outline for quick sign-off.",
    },
    {
      id: "pr-3",
      title: "Film & capture",
      description: "9:16 video filming, crisp lighting, clean audio, and sharp app recordings.",
    },
    {
      id: "pr-4",
      title: "Edit & polish",
      description: "Tight pacing, dynamic captions, sound cues, and native mobile formatting.",
    },
    {
      id: "pr-5",
      title: "Deliver & refine",
      description: "Final HD exports delivered ready to post, including one smooth revision pass.",
    },
  ],

  contactTitleStart: "Have a product",
  contactTitleAccent: "worth showing off?",
  contactSubtitle:
    "Currently open for UGC retainers, single launch sprints, and paid ad creative bundles. Send your brief or say hello directly.",
  contactActions: [
    {
      id: "ct-1",
      label: "Send an Instagram DM",
      sublabel: "@yourhandle",
      url: "https://instagram.com",
    },
    {
      id: "ct-2",
      label: "Email for brand deals",
      sublabel: "hello@yourbrand.ugc",
      url: "mailto:hello@yourbrand.ugc",
    },
  ],
};
