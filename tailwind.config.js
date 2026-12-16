/** Tailwind 配置：布局类由 Tailwind 负责，交互组件由 MUI 负责。 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bili: {
          pink: '#FB7299',
          blue: '#00AEEC',
          orange: '#F5A623',
          purple: '#8B5CF6',
        },
      },
      boxShadow: {
        card: '0 2px 12px rgba(0, 0, 0, 0.06)',
      },
    },
  },
  plugins: [],
};
