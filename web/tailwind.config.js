/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        midnight: {
          950: '#070B14',
          900: '#0B1120',
          850: '#101828',
          800: '#162033',
          700: '#1E2C45',
          600: '#2A3B5B',
        },
        owl: {
          amber: '#F59E0B',
          gold: '#FBBF24',
          emerald: '#10B981',
          coral: '#F43F5E',
          indigo: '#6366F1',
          sky: '#38BDF8',
        },
      },
    },
  },
  plugins: [],
};
