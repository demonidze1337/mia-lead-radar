/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0B0D10',
        surface: '#14171C',
        raised: '#1C2027',
        line: '#2A3038',
        'line-strong': '#3B4350',
        ink: '#0B0D10',
        'ink-text': '#F2F4F7',
        muted: '#98A2B3',
        accent: '#FF7A2F',
        'accent-ink': '#160A03',
        sky: '#38BDF8',
        success: '#4ADE80',
        warn: '#FBBF24',
        live: '#FF4D6D',
        panel: '#14171C',
        edge: '#2A3038',
        mint: '#FF7A2F',
        cyan: '#38BDF8',
      },
      boxShadow: {
        popover: '0 18px 42px rgba(0, 0, 0, 0.72)',
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
};
