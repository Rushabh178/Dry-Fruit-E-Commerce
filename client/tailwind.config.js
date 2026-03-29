/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fffdf8',
          100: '#f7f0e3',
          200: '#ecd8b6',
          300: '#ddb886',
          400: '#c99655',
          500: '#ae7a3f',
          600: '#8f5f2f',
          700: '#6f4724',
          800: '#4f3119',
          900: '#2f1d0f'
        }
      },
      boxShadow: {
        premium: '0 10px 30px rgba(47, 29, 15, 0.16)'
      }
    }
  },
  plugins: []
};
