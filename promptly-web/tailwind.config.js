/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'brand-black': 'rgb(var(--brand-black) / <alpha-value>)',
        'brand-surface': 'rgb(var(--brand-surface) / <alpha-value>)',
        'brand-border': 'rgb(var(--brand-border) / <alpha-value>)',
        'brand-purple': {
          DEFAULT: '#A855F7',
          dark: '#7E22CE',
        },
        'brand-blue': '#3B82F6',
        'brand-gray': {
          light: 'rgb(var(--brand-gray-light) / <alpha-value>)',
          DEFAULT: 'rgb(var(--brand-gray) / <alpha-value>)',
          dark: '#3f3f46'
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      borderRadius: {
        '4xl': '20px',
      },
      boxShadow: {
        'glow-purple': '0 0 15px 0 rgba(168, 85, 247, 0.3)',
        'glow-purple-lg': '0 0 30px 0 rgba(168, 85, 247, 0.4)',
        'glow-blue': '0 0 15px 0 rgba(59, 130, 246, 0.3)',
        'inner-glow': 'inset 0 1px 2px 0 rgba(255, 255, 255, 0.05)',
      },
      backgroundImage: {
        'purple-gradient-glow': 'radial-gradient(circle at 50% 0%, rgba(126, 34, 206, 0.2) 0%, rgba(15, 15, 15, 0) 40%)',
      },
      keyframes: {
        glow: {
          '0%, 100%': { opacity: 0.7 },
          '50%': { opacity: 1 },
        }
      },
      animation: {
        glow: 'glow 4s ease-in-out infinite',
      }
    },
  },
  plugins: [],
};
