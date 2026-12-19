/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        aid: {
          50:  '#f0f9f4',
          100: '#dcf1e6',
          200: '#bbe3ce',
          300: '#8acdb0',
          400: '#56b08d',
          500: '#34936e',
          600: '#257658',
          700: '#1e5f47',
          800: '#1a4c39',
          900: '#163f30',
          950: '#0b231b',
        },
        // Operations UI tokens (build plan section 5)
        pine: '#102F2B',
        canvas: '#F4F6F3',
        line: '#DCE4DE',
        ink: '#152F2B',
        muted: '#536961',
        action: { DEFAULT: '#116753', hover: '#0D5343' },
        transit: { DEFAULT: '#1D4ED8', bg: '#EAF0FE' },
        hold: { DEFAULT: '#B45309', bg: '#FDF3E5' },
        disc: { DEFAULT: '#9A3412', bg: '#FBEAE3' },
        ack: { DEFAULT: '#15803D', bg: '#E8F5EC' },
        danger: '#ef4444',
        warning: '#f59e0b',
        safe: '#22c55e',
      },
      fontFamily: {
        display: ['"Syne"', 'sans-serif'],
        body: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
}
