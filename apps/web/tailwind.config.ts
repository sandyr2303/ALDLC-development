import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: '#1B3A6B',
        accent: '#2563EB',
        'bg-dark': '#0F172A',
        'bg-light': '#F8FAFC',
        surface: '#1E293B',
        border: '#334155',
        'text-primary': '#F1F5F9',
        'text-secondary': '#94A3B8',
      },
      fontFamily: {
        mono: ['IBM Plex Mono', 'monospace'],
        ui: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}

export default config
