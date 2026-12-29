import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#1B5E20',
          50: '#EEF6EF',
          100: '#D5EBD6',
          200: '#ACD7AE',
          600: '#256F2B',
          700: '#1B5E20',
          800: '#144918',
          900: '#0E3511',
        },
        leaf: {
          DEFAULT: '#4CAF50',
          50: '#F1F8F1',
          100: '#DCEDD9',
          500: '#4CAF50',
          600: '#3D9140',
        },
        amberwarn: {
          DEFAULT: '#F59E0B',
          50: '#FFFBEB',
          100: '#FEF3C7',
          600: '#D97706',
          700: '#B45309',
        },
        alertred: {
          DEFAULT: '#DC2626',
          50: '#FEF2F2',
          100: '#FEE2E2',
          700: '#B91C1C',
        },
        slatebg: '#F8FAFC',
        charcoal: '#0F172A',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(15, 23, 42, 0.06), 0 1px 2px -1px rgba(15, 23, 42, 0.04)',
        elevated: '0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 8px 10px -6px rgba(15, 23, 42, 0.04)',
      },
    },
  },
  plugins: [],
} satisfies Config;
