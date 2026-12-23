import { defineConfig } from 'orval';

export default defineConfig({
  gwen: {
    input: './openapi.json',
    output: {
      target: './src/generated/api.ts',
      schemas: './src/generated/model',
      client: 'react-query',
      httpClient: 'axios',
      override: {
        mutator: {
          path: './src/mutator/axios.ts',
          name: 'customInstance',
        },
      },
    },
  },
});
