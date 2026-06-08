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
