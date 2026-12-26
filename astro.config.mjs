// @ts-check
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vue from '@astrojs/vue';
import node from '@astrojs/node';


// https://astro.build/config
//Configuracion principal de Astro
export default defineConfig({
  base: '/app/',
  vite: {plugins: [tailwindcss()]},
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [
    react({ include: ['**/react/**', '**/*.tsx', '**/*.jsx'] }),
    vue(),
  ]
});