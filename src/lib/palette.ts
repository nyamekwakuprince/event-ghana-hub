import type { BrandPalette } from "./org";

type Hsl = { h: number; s: number; l: number };

const namedColors: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ff0000",
  green: "#008000",
  blue: "#0000ff",
  yellow: "#ffff00",
  orange: "#ffa500",
  purple: "#800080",
  pink: "#ffc0cb",
  brown: "#a52a2a",
  navy: "#000080",
  teal: "#008080",
  cyan: "#00ffff",
  magenta: "#ff00ff",
  lime: "#00ff00",
  olive: "#808000",
  maroon: "#800000",
  grey: "#808080",
  gray: "#808080",
  coral: "#ff7f50",
  gold: "#ffd700",
  indigo: "#4b0082",
  violet: "#ee82ee",
  turquoise: "#40e0d0",
  beige: "#f5f5dc",
  crimson: "#dc143c",
  tomato: "#ff6347",
};

export function resolveColorInput(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(normalized)) return normalized;
  if (/^#[0-9a-f]{3}$/i.test(normalized))
    return `#${normalized
      .slice(1)
      .split("")
      .map((channel) => channel + channel)
      .join("")}`;
  if (namedColors[normalized]) return namedColors[normalized];

  if (typeof document !== "undefined") {
    const probe = document.createElement("span");
    probe.style.color = normalized;
    if (probe.style.color) {
      document.body.appendChild(probe);
      const computed = getComputedStyle(probe).color;
      probe.remove();
      const channels = computed.match(/\d+(?:\.\d+)?/g)?.map(Number);
      if (channels && channels.length >= 3) {
        return `#${channels
          .slice(0, 3)
          .map((channel) => Math.round(channel).toString(16).padStart(2, "0"))
          .join("")}`;
      }
    }
  }
  return null;
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function hexToHsl(hex: string): Hsl {
  const value = hex.replace("#", "");
  const channels =
    value.length === 3
      ? value.split("").map((channel) => channel + channel)
      : [value.slice(0, 2), value.slice(2, 4), value.slice(4, 6)];
  const red = Number.parseInt(channels[0] || "00", 16) / 255;
  const green = Number.parseInt(channels[1] || "00", 16) / 255;
  const blue = Number.parseInt(channels[2] || "00", 16) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (!delta) return { h: 0, s: 0, l: lightness };

  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return { h: hue * 60, s: saturation, l: lightness };
}

function hslToHex({ h, s, l }: Hsl) {
  const saturation = clamp(s);
  const lightness = clamp(l);
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const section = (((h % 360) + 360) % 360) / 60;
  const x = chroma * (1 - Math.abs((section % 2) - 1));
  const [red, green, blue] =
    section < 1
      ? [chroma, x, 0]
      : section < 2
        ? [x, chroma, 0]
        : section < 3
          ? [0, chroma, x]
          : section < 4
            ? [0, x, chroma]
            : section < 5
              ? [x, 0, chroma]
              : [chroma, 0, x];
  const match = lightness - chroma / 2;
  return `#${[red, green, blue]
    .map((channel) =>
      Math.round((channel + match) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function rotate(color: Hsl, degrees: number, lightness = color.l, saturation = color.s) {
  return hslToHex({ h: color.h + degrees, s: saturation, l: lightness });
}

function relativeLuminance(hex: string) {
  const value = hex.replace("#", "");
  const channels = [value.slice(0, 2), value.slice(2, 4), value.slice(4, 6)].map(
    (channel) => Number.parseInt(channel, 16) / 255,
  );
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
}

function contrastRatio(first: string, second: string) {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

function readableText(background: string) {
  return contrastRatio(background, "#FFFFFF") >= contrastRatio(background, "#18352D")
    ? "#FFFFFF"
    : "#18352D";
}

export type PaletteCandidate = {
  name: string;
  description: string;
  palette: BrandPalette;
  colors: string[];
};

export function generatePalettes(baseColor: string, generation = 0): PaletteCandidate[] {
  const rawBase = hexToHsl(baseColor);
  const offset = generation * 31;
  if (rawBase.s < 0.08) {
    const lightness = clamp(rawBase.l, 0.06, 0.94);
    const neutral = (value: number) => hslToHex({ h: 0, s: 0, l: value });
    const neutralSets = [
      [
        neutral(Math.max(0.08, lightness * 0.35)),
        neutral(Math.max(0.16, lightness * 0.55)),
        neutral(Math.max(0.28, lightness * 0.75)),
        neutral(Math.min(0.92, lightness + 0.18)),
        neutral(Math.min(0.98, lightness + 0.3)),
      ],
      [
        neutral(Math.max(0.12, lightness * 0.5)),
        neutral(Math.max(0.22, lightness * 0.7)),
        neutral(Math.min(0.9, lightness + 0.08)),
        neutral(Math.min(0.96, lightness + 0.2)),
        neutral(Math.min(1, lightness + 0.35)),
      ],
      [
        neutral(Math.max(0.06, lightness * 0.25)),
        neutral(Math.max(0.18, lightness * 0.48)),
        neutral(Math.max(0.34, lightness * 0.68)),
        neutral(Math.min(0.88, lightness + 0.12)),
        neutral(Math.min(0.97, lightness + 0.25)),
      ],
      [
        neutral(Math.max(0.1, lightness * 0.42)),
        neutral(Math.max(0.26, lightness * 0.62)),
        neutral(Math.min(0.86, lightness + 0.04)),
        neutral(Math.min(0.95, lightness + 0.16)),
        neutral(Math.min(0.99, lightness + 0.28)),
      ],
    ];
    const colors = neutralSets[generation % neutralSets.length] ?? neutralSets[0]!;
    const primary = colors[0]!;
    return [
      {
        name: "Monochrome",
        description: "A clean, balanced neutral theme.",
        palette: {
          primary,
          secondary: colors[4]!,
          accent: colors[2]!,
          text: readableText(primary),
        },
        colors,
      },
      {
        name: "Soft neutral",
        description: "A lighter, quieter neutral theme.",
        palette: {
          primary: colors[1]!,
          secondary: colors[4]!,
          accent: colors[2]!,
          text: readableText(colors[1]!),
        },
        colors,
      },
      {
        name: "High contrast",
        description: "Strong light and dark tones for clarity.",
        palette: {
          primary: colors[0]!,
          secondary: colors[3]!,
          accent: colors[1]!,
          text: readableText(colors[0]!),
        },
        colors,
      },
      {
        name: "Minimal",
        description: "A restrained palette for a modern feel.",
        palette: {
          primary: colors[2]!,
          secondary: colors[4]!,
          accent: colors[0]!,
          text: readableText(colors[2]!),
        },
        colors,
      },
    ];
  }

  const base = { ...rawBase, s: Math.max(rawBase.s, 0.58), l: clamp(rawBase.l, 0.34, 0.62) };
  const monochromaticPrimary = rotate(base, offset, clamp(base.l * 0.8), base.s);
  const analogousPrimary = rotate(base, offset - 24, base.l, base.s);
  const complementaryPrimary = rotate(base, offset, base.l, base.s);
  const mutedPrimary = rotate(base, offset + 18, Math.max(0.32, base.l * 0.78), base.s * 0.48);
  const monochromaticColors = [
    rotate(base, offset, 0.25, base.s),
    rotate(base, offset, 0.38, base.s),
    rotate(base, offset, 0.52, base.s),
    rotate(base, offset, 0.7, base.s * 0.8),
    rotate(base, offset, 0.9, base.s * 0.55),
  ];
  const analogousColors = [
    rotate(base, offset - 42, 0.3, base.s),
    rotate(base, offset - 22, 0.44, base.s),
    rotate(base, offset, 0.58, base.s),
    rotate(base, offset + 24, 0.68, base.s * 0.85),
    rotate(base, offset + 45, 0.78, base.s * 0.7),
  ];
  const complementaryColors = [
    rotate(base, offset, 0.22, base.s),
    rotate(base, offset, 0.36, base.s),
    rotate(base, offset, 0.5, base.s),
    rotate(base, offset + 180, 0.58, base.s),
    rotate(base, offset + 180, 0.72, base.s * 0.85),
  ];
  const pastelColors = [
    rotate(base, offset + 8, 0.48, base.s * 0.42),
    rotate(base, offset + 24, 0.66, base.s * 0.42),
    rotate(base, offset + 42, 0.78, base.s * 0.4),
    rotate(base, offset + 60, 0.86, base.s * 0.35),
    rotate(base, offset + 78, 0.92, base.s * 0.3),
  ];

  return [
    {
      name: "Monochromatic",
      description: "A focused family of shades with a crisp contrast accent.",
      palette: {
        primary: monochromaticPrimary,
        secondary: monochromaticColors[4]!,
        accent: monochromaticColors[2]!,
        text: readableText(monochromaticPrimary),
      },
      colors: monochromaticColors,
    },
    {
      name: "Analogous",
      description: "Neighbouring hues for a naturally harmonious feel.",
      palette: {
        primary: analogousPrimary,
        secondary: analogousColors[4]!,
        accent: analogousColors[2]!,
        text: readableText(analogousPrimary),
      },
      colors: analogousColors,
    },
    {
      name: "Complementary",
      description: "A confident base and direct opposite for standout actions.",
      palette: {
        primary: complementaryPrimary,
        secondary: complementaryColors[2]!,
        accent: complementaryColors[4]!,
        text: readableText(complementaryPrimary),
      },
      colors: complementaryColors,
    },
    {
      name: "Soft pastel",
      description: "A gentler, muted version for a lighter atmosphere.",
      palette: {
        primary: mutedPrimary,
        secondary: pastelColors[4]!,
        accent: pastelColors[1]!,
        text: readableText(mutedPrimary),
      },
      colors: pastelColors,
    },
  ];
}
