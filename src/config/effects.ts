/**
 * Global visual effect settings.
 * Set `GLASS_SHATTER_ENABLED` to `false` to completely turn off the
 * glass shatter CTA transition across the site.
 */
export const EFFECTS_CONFIG = {
  GLASS_SHATTER_ENABLED: false,
  CRACK_DURATION_MS: 300,
  SHARD_FALL_DURATION_MS: 1200,
  MIN_SHARDS: 32,
  MAX_SHARDS: 42,
} as const;
