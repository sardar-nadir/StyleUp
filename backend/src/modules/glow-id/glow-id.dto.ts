export interface GlowIdDto {
  glowId: string;
  /** Canonical, shareable link. Stable: safe to encode in a QR code. */
  shareUrl: string;
}
