/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#1B6B93',
          50: '#E8F4F8',
          100: '#D1E9F1',
          200: '#A3D3E3',
          300: '#75BDD5',
          400: '#47A7C7',
          500: '#1B6B93',
          600: '#175B7D',
          700: '#134B67',
          800: '#0F3B51',
          900: '#0B2B3B',
        },
        success: {
          DEFAULT: '#2E7D32',
          light: '#4CAF50',
          dark: '#1B5E20',
        },
        warning: {
          DEFAULT: '#E65100',
          light: '#FF8F00',
          dark: '#BF360C',
        },
        danger: {
          DEFAULT: '#C62828',
          light: '#EF5350',
          dark: '#B71C1C',
        },
        neutral: {
          bg: '#F5F5F5',
          text: '#333333',
          border: '#E0E0E0',
          muted: '#757575',
        },
        schedule: {
          h: '#FFA726',
          h1: '#EF6C00',
          x: '#C62828',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Roboto', 'system-ui', 'sans-serif'],
        mono: ['Roboto Mono', 'monospace'],
      },
      fontSize: {
        'body-min': ['14px', '20px'],
        amount: ['18px', '24px'],
      },
      minWidth: {
        touch: '48px',
      },
      minHeight: {
        touch: '48px',
      },
    },
  },
  plugins: [],
};
