import type { Config } from "tailwindcss";

/**
 * Tailwind config for Rikumi Mita.
 *
 * Two color families:
 *  - `rikumi.*`  → the CHARACTER canon (brown skin, forest-green hair, green/blue
 *                  heterochromia, cream cat-ear fur, black choker). Used by the avatar rig.
 *  - `ui.*`      → the APP/room accents (pink / teal / neon). Used by chat + overlays.
 */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        rikumi: {
          skin: "#b07a52",
          "skin-shadow": "#8a5a39",
          "skin-light": "#c8966e",
          hair: "#2f7d4f",
          "hair-shadow": "#1c4f33",
          "hair-light": "#46a86a",
          "eye-green": "#37c66b",
          "eye-blue": "#3a7be0",
          ear: "#171419",
          "ear-inner": "#f2e4cf",
          choker: "#13111a",
          blush: "#e87fa0",
        },
        ui: {
          pink: "#ff7eb6",
          "pink-soft": "#ffd0e6",
          teal: "#3fd9d0",
          "teal-soft": "#bff4f0",
          purple: "#a06bff",
          cyan: "#5be1ff",
          ink: "#1a1626",
          "ink-soft": "#2a2440",
          panel: "rgba(26, 22, 38, 0.72)",
        },
      },
      fontFamily: {
        sans: ["var(--font-app)", "ui-rounded", "Quicksand", "system-ui", "sans-serif"],
      },
      keyframes: {
        "bounce-dot": {
          "0%, 80%, 100%": { transform: "translateY(0)", opacity: "0.5" },
          "40%": { transform: "translateY(-5px)", opacity: "1" },
        },
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "neon-pulse": {
          "0%, 100%": { opacity: "0.85" },
          "50%": { opacity: "0.45" },
        },
        "float-up": {
          "0%": { transform: "translateY(0)", opacity: "0" },
          "10%": { opacity: "0.7" },
          "100%": { transform: "translateY(-120px)", opacity: "0" },
        },
      },
      animation: {
        "bounce-dot": "bounce-dot 1.2s infinite ease-in-out",
        "fade-in-up": "fade-in-up 0.25s ease-out",
        "neon-pulse": "neon-pulse 3.5s infinite ease-in-out",
        "float-up": "float-up linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
