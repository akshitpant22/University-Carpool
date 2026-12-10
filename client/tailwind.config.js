import forms from '@tailwindcss/forms';

export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}'
  ],
  theme: {
    extend: {
      colors: {
        'primary': '#0F766E',
        'on-primary': '#FFFFFF',
        'primary-container': '#E8F3F0',
        'on-primary-container': '#003733',
        'primary-hover': '#00504A',
        'accent-blue': '#1D4ED8',
        'on-accent-blue': '#FFFFFF',
        'accent-blue-container': '#EFF6FF',
        'on-accent-blue-container': '#1E3A8A',
        'accent-warm': '#C2410C',
        'on-accent-warm': '#FFFFFF',
        'accent-warm-container': '#FFF7ED',
        'on-accent-warm-container': '#7C2D12',
        'surface': '#FFFFFF',
        'surface-canvas': '#F7F7F5',
        'surface-subtle': '#FAFAF9',
        'surface-container': '#F1F0EE',
        'on-surface': '#18181B',
        'on-surface-variant': '#52525B',
        'on-surface-muted': '#71717A',
        'outline': '#E7E5E4',
        'outline-strong': '#D6D3D1',
        'success': '#15803D',
        'on-success': '#FFFFFF',
        'success-container': '#E8F3F0',
        'on-success-container': '#003733',
        'warning': '#D97706',
        'on-warning': '#2F1500',
        'warning-container': '#FFEDE3',
        'on-warning-container': '#6E3900',
        'error': '#DC2626',
        'on-error': '#FFFFFF',
        'error-container': '#FFEDEA',
        'on-error-container': '#93000B'
      },
      borderRadius: {
        'sm': '6px',
        'DEFAULT': '8px',
        'md': '12px',
        'lg': '16px',
        'xl': '20px',
        'full': '9999px'
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '12px',
        'gutter-lg': '16px',
        'card-pad': '20px',
        'card-pad-lg': '24px',
        'section': '32px',
        'page-margin': '24px'
      },
      fontFamily: {
        'display': ['"Plus Jakarta Sans"', 'sans-serif'],
        'headline': ['"Plus Jakarta Sans"', 'sans-serif'],
        'title': ['"Plus Jakarta Sans"', 'sans-serif'],
        'body': ['"Instrument Sans"', 'sans-serif'],
        'label': ['"Instrument Sans"', 'sans-serif'],
        'mono': ['"Source Code Pro"', 'monospace']
      },
      fontSize: {
        'display-lg': ['36px', { lineHeight: '42px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'display-lg-mobile': ['28px', { lineHeight: '34px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'headline-lg': ['24px', { lineHeight: '30px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'headline-md': ['20px', { lineHeight: '26px', letterSpacing: '-0.15px', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '22px', letterSpacing: '0px', fontWeight: '600' }],
        'body-lg': ['16px', { lineHeight: '24px', letterSpacing: '0px', fontWeight: '400' }],
        'body-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.1px', fontWeight: '600' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.2px', fontWeight: '600' }],
        'mono-sm': ['12px', { lineHeight: '16px', letterSpacing: '0px', fontWeight: '500' }]
      },
      transitionDuration: {
        'state-change': '120ms',
        'surface-enter': '220ms',
        'surface-exit': '150ms'
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)'
      }
    }
  },
  plugins: [forms]
};
