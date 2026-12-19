/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FFFBF7',
        peach: {
          50: '#FFF4F0',
          100: '#FFE8DC',
          200: '#FFD0BC',
          300: '#FBB49A',
          400: '#F89B84',
          500: '#F48C72',
          600: '#E57358',
        },
        sage: {
          50: '#EDF9F3',
          100: '#D4F1E2',
          200: '#B1E4CB',
          400: '#7CC4A6',
          600: '#4EA07F',
        },
        sky: {
          50: '#EEF6FF',
          100: '#D9EBFF',
          200: '#B8DAFF',
          400: '#6EB5FF',
          500: '#55A4F5',
          600: '#4292E8',
        },
        butter: {
          50: '#FFF9E6',
          100: '#FFF0C2',
          400: '#F6C85F',
          600: '#D9A12B',
        },
        lavender: {
          50: '#F4F0FF',
          100: '#E8E0FF',
          400: '#A78BFA',
          600: '#7C5CE6',
        },
        ink: {
          900: '#3B2F2F',
          600: '#6E5D59',
          400: '#9F8E89',
        },
      },
      fontFamily: {
        sans: [
          '"Noto Sans KR"',
          '"Apple SD Gothic Neo"',
          '"Malgun Gothic"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
};
