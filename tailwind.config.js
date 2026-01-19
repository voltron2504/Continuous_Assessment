import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: [
    "./index.html",
    "./**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        "charcoal": "#12181b",
        "slate-deep": "#1e293b",
        "teal-accent": "#0d9488",
        "teal-glow": "#14b8a6",
        "primary": "#34d399",
        "primary-soft": "#a7f3d0",
        "glass-teal": "#2dd4bf",
        "glass-violet": "#8b5cf6",
        "glass-rose": "#f43f5e",
        "surface-dark": "#030712"
      },
      fontFamily: {
        "sans": ["Inter", "sans-serif"],
        "serif": ["Crimson Pro", "serif"],
        "display": ["Lexend", "sans-serif"],
        "plus": ["Plus Jakarta Sans", "sans-serif"]
      },
      borderRadius: {
        "glass-lg": "1.25rem",
        "glass-xl": "2rem",
      }
    },
  },
  plugins: [
    forms,
    containerQueries,
  ],
}
