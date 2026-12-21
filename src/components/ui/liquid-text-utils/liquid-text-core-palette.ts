export type BjorkTone = "dark" | "light";

export const BJORK_PALETTE: Record<
  BjorkTone,
  { background: string; text: string; accent: string }
> = {
  dark: {
    background: "#0B0B0D",
    text: "#FFF4B8",
    accent: "#D2042D",
  },
  light: {
    background: "#FFFFFF",
    text: "#0B0B0D",
    accent: "#D2042D",
  },
};
