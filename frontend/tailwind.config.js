/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#080c12',
        surface: '#0e1520',
        raised: '#152030',
        line: '#1f2d42',
        'line-strong': '#304564',
        ink: '#080c12',
        'ink-text': '#edf3fa',
        muted: '#8b9cb5',
        accent: '#2dd4bf',
        'accent-ink': '#04211c',
        sky: '#38bdf8',
        panel: '#0e1520',
        edge: '#1f2d42',
        mint: '#2dd4bf',
        cyan: '#38bdf8',
      },
      boxShadow: {
        glow: '0 8px 30px rgba(4, 12, 24, 0.45)',
        popover: '0 16px 40px rgba(2, 6, 14, 0.72)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
