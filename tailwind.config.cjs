/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    screens: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
      landscape: { raw: '(orientation: landscape) and (max-width: 1023px)' },
    },
    extend: {
      colors: {
        charcoal: '#12181b',
        'slate-deep': '#1e293b',
        'teal-accent': '#0d9488',
        'teal-glow': '#14b8a6',
        primary: '#34d399',
        'primary-soft': '#a7f3d0',
        'glass-teal': '#2dd4bf',
        'glass-violet': '#8b5cf6',
        'glass-rose': '#f43f5e',
        'surface-dark': '#030712',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        serif: ['Crimson Pro', 'serif'],
        display: ['Lexend', 'sans-serif'],
        plus: ['Plus Jakarta Sans', 'sans-serif'],
      },
      borderRadius: {
        'glass-lg': '1.25rem',
        'glass-xl': '2rem',
      },
    },
  },
  plugins: [require('@tailwindcss/forms'), require('@tailwindcss/container-queries')],
};
