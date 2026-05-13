import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "#0e0e0e",
          containerLow: "#131313",
          container: "#1a1919",
          containerHigh: "#202020",
          containerHighest: "#262626",
        },
        on: {
          surface: "#e7e5e4",
          surfaceVariant: "#acabaa",
          surfaceDim: "#5a5a5a",
        },
        primary: {
          DEFAULT: "#ff007d",
          deep: "#7a003c",
          dim: "#cc0064",
        },
        secondary: "#FFFFFF",
        tertiary: "#8f657d",
        outlineVariant: "#484848",
        danger: "#ef4444",
        success: "#10b981",
        warning: "#f59e0b",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        sans: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      fontSize: {
        "display-lg": ["3.5rem", { lineHeight: "1.02", letterSpacing: "-0.03em" }],
        "display-md": ["2.5rem", { lineHeight: "1.05", letterSpacing: "-0.025em" }],
        "display-xl": ["5rem", { lineHeight: "0.95", letterSpacing: "-0.035em" }],
        "label-sm": ["0.6875rem", { lineHeight: "1", letterSpacing: "0.1em" }],
      },
      borderRadius: {
        DEFAULT: "0.125rem",
        lg: "0.25rem",
        xl: "0.5rem",
        full: "9999px",
      },
    },
  },
  plugins: [],
};

export default config;
