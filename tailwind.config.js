/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)', sb: 'var(--sb)', card: 'var(--card)', modal: 'var(--modal)', field: 'var(--field)',
        line: 'var(--line)', tx: 'var(--tx)', mu: 'var(--mu)', inc: 'var(--inc)', exp: 'var(--exp)', trf: 'var(--trf)',
        ac: 'var(--ac)', ac2: 'var(--ac2)', tint: 'var(--tint)', onac: 'var(--onac)'
      },
      fontFamily: { sans: ['Inter', 'Vazirmatn', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '18px' }
    }
  },
  plugins: []
};
