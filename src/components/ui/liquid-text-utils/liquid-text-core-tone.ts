import type { BjorkTone } from "./liquid-text-core-palette";

export function useBjorkTone(tone?: BjorkTone): BjorkTone {
  if (tone) return tone;
  return "dark";
}
