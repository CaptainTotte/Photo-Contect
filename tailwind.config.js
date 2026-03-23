/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        discord: {
          900: '#111214',
          800: '#1e1f22',
          700: '#2b2d31',
          600: '#313338',
          500: '#5865f2',
          400: '#7289da',
          text: '#f2f3f5',
          muted: '#b5bac1',
        },
      },
      boxShadow: {
        glow: '0 0 80px rgba(88, 101, 242, 0.35)',
      },
    },
  },
  plugins: [],
}
