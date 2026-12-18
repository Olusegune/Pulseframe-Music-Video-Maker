/** Delivery choices: how good the file is, how its sound is kept, and which place it is for. The engine file analysis/pulseframe_analysis/delivery_profiles.json is the source of truth; a test keeps this copy equal to it. */
export type Quality = "small" | "medium" | "large" | "master";
export type SoundId = "aac128" | "aac192" | "aac256" | "aac320" | "pcm24";
export type Fit = "fill" | "blur";

export const QUALITIES: { id: Quality; label: string; use: string; container: "mp4" | "mov"; video: string; audio: SoundId; bpp: [number, number] }[] = [
  {
    "id": "small",
    "label": "Small",
    "use": "A light copy to preview or send quickly",
    "container": "mp4",
    "video": "H.264",
    "audio": "aac128",
    "bpp": [
      0.03,
      0.07
    ]
  },
  {
    "id": "medium",
    "label": "Medium",
    "use": "High quality for everyday sharing",
    "container": "mp4",
    "video": "H.264",
    "audio": "aac192",
    "bpp": [
      0.06,
      0.12
    ]
  },
  {
    "id": "large",
    "label": "Large",
    "use": "Premium delivery: the film as it was made, not re-encoded",
    "container": "mp4",
    "video": "H.264",
    "audio": "aac320",
    "bpp": [
      0.08,
      0.2
    ]
  },
  {
    "id": "master",
    "label": "Master",
    "use": "For editing and keeping: ProRes 422 HQ with lossless sound",
    "container": "mov",
    "video": "ProRes 422 HQ",
    "audio": "pcm24",
    "bpp": [
      3.0,
      4.0
    ]
  }
];

export const SOUNDS: { id: SoundId; label: string; kbps: number; needsMov?: boolean }[] = [
  {
    "id": "aac128",
    "label": "AAC 128 kbps",
    "kbps": 128
  },
  {
    "id": "aac192",
    "label": "AAC 192 kbps",
    "kbps": 192
  },
  {
    "id": "aac256",
    "label": "AAC 256 kbps",
    "kbps": 256
  },
  {
    "id": "aac320",
    "label": "AAC 320 kbps",
    "kbps": 320
  },
  {
    "id": "pcm24",
    "label": "Lossless (24-bit PCM)",
    "kbps": 2304,
    "needsMov": true
  }
];

export const PLATFORMS: { id: string; label: string; preset: string; quality: Quality; note: string }[] = [
  {
    "id": "youtube",
    "label": "YouTube",
    "preset": "natural16",
    "quality": "large",
    "note": "Plays everywhere. Upload the Large file; YouTube makes its own smaller versions."
  },
  {
    "id": "youtube_shorts",
    "label": "YouTube Shorts",
    "preset": "vertical",
    "quality": "medium",
    "note": "Vertical 9:16. Check YouTube's current length limit before uploading."
  },
  {
    "id": "tiktok",
    "label": "TikTok",
    "preset": "vertical",
    "quality": "medium",
    "note": "Vertical 9:16. Check TikTok's current length and size limits."
  },
  {
    "id": "reels",
    "label": "Instagram Reels",
    "preset": "vertical",
    "quality": "medium",
    "note": "Vertical 9:16. Check Instagram's current length limit."
  },
  {
    "id": "instagram_feed",
    "label": "Instagram feed",
    "preset": "portrait",
    "quality": "medium",
    "note": "Portrait 4:5 uses the most room in the feed."
  },
  {
    "id": "facebook",
    "label": "Facebook",
    "preset": "natural16",
    "quality": "medium",
    "note": "A 16:9 or square film works well in the feed."
  },
  {
    "id": "cinematic",
    "label": "Cinematic widescreen",
    "preset": "cinema",
    "quality": "large",
    "note": "2.39:1 widescreen with black bars on a normal screen."
  },
  {
    "id": "presentation",
    "label": "Presentation and large screens",
    "preset": "youtube4k",
    "quality": "large",
    "note": "3840×2160 for big screens and projectors."
  },
  {
    "id": "post",
    "label": "Professional post-production",
    "preset": "natural",
    "quality": "master",
    "note": "ProRes with lossless sound, in your project's own shape."
  }
];

const WIDE = new Set(["youtube", "youtube4k", "ultrawide", "cinema", "flat", "cinema4k", "classic"]);
/** The frame a platform wants for a project whose own shape is `natural` (the same rule as deliver.platform in the engine). */
export function platformPreset(preset: string, natural: string): string {
  if (preset === "natural") return natural;
  if (preset === "natural16") return WIDE.has(natural) ? natural : "youtube";
  return preset;
}

/** What a delivery file will weigh and hold, before it is made (the same sums as deliver.estimate in the engine). A range, and only a guess. */
export function deliveryEstimate(w: number, h: number, seconds: number, quality: Quality, sound?: SoundId) {
  const q = QUALITIES.find((x) => x.id === quality)!;
  const s = SOUNDS.find((x) => x.id === (sound ?? q.audio))!;
  const px = w * h * 24 * Math.max(0, seconds), snd = s.kbps * 1000 * Math.max(0, seconds);
  const mb = (b: number) => (px * b + snd) / 8 / 1e6;
  return { low: mb(q.bpp[0]), high: mb(q.bpp[1]), container: q.container === "mov" || s.needsMov ? "mov" : "mp4", video: q.video, sound: s.label };
}
