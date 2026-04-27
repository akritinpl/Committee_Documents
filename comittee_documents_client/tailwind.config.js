export default {
  content: ['./src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        G_orange: '#CC4E00',  // Gettysburg orange — replaces Tailwind's orange scale
        G_blue: '#1948B4',  // Gettysburg blue — replaces Tailwind's blue scale
        G_red: '#FF0000',  // Gettysburg red — replaces Tailwind's red scale
        navy: '#043371',
        sapphire: '#043B82',
        cornflower: '#84BAFF', // light blue
        alabaster: '#F5F5F5', // light silver
        silver: '#C0C0C0',
        grey: '#747474',
        black: '#222222'
      },
      fontFamily: {
        sans: ['Helvetica', 'Arial', 'sans-serif'],
        heading: ['Helvetica', 'Arial', 'sans-serif'],
        body: ['Georgia', 'serif'],
      },
      fontSize: {
        'delta': ['35px', { lineHeight: '42px', letterSpacing: '-0.04em' }],
        'epsilon': ['25px', { lineHeight: '37px', letterSpacing: '-0.04em' }],
        'zeta': ['17px', { lineHeight: '24px', letterSpacing: '-0.04em' }],
        'eta': ['14px', { lineHeight: '24px', letterSpacing: '0.01em' }],
      },
    },
  },

  plugins: [
    require('@tailwindcss/typography'),
  ],
}