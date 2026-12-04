import { createTsdownConfig } from '@repo/tsdown';

export default createTsdownConfig({
  format: {
    cjs: {
      define: {
        'import.meta.env': 'undefined'
      }
    },
    esm: {}
  }
});
