import { media } from './src/styles/media.mjs';

// Each alias stands for an entire query, including any pointer alternative.
export default {
  plugins: [{
    postcssPlugin: 'site-media',
    AtRule: {
      media(rule) {
        if (!rule.params.includes('(--')) return;
        const query = media[rule.params];
        if (!query) throw rule.error(`Unknown or combined media alias: ${rule.params}`);
        rule.params = query;
      },
    },
  }],
};
