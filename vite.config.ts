import tailwindcss from '@tailwindcss/vite'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { skillsPlugin } from './tools/build/skills-plugin.ts'

// Crawled links to files, such as showcase images, are assets and stay as built.
// Addresses for programs answer when asked, so there is nothing to build.
const isPage = (path: string) => {
  return !path.includes('#') && !path.startsWith('/api/') && !/\.[a-z0-9]+$/i.test(path)
}

// Every page is rendered at build time. Crawling the links from the catalog reaches each
// /skills/<name> page, so a new skill folder needs no route list.
export default defineConfig({
  server: { port: 3000 },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                {
                  name: 'react-runtime',
                  test: /[\\/]node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
                },
              ],
            },
          },
        },
      },
    },
  },
  // The footer's year comes from the build, so the prerendered page and the browser agree on it.
  define: { 'import.meta.env.BUILD_YEAR': JSON.stringify(String(new Date().getFullYear())) },
  plugins: [
    // First, as its docs ask. It serves the devtools in dev and strips them from the build.
    devtools(),
    tailwindcss(),
    // Validates skills/ and showcase/, publishes the showcase media, sitemap.xml, robots.txt and llms.txt.
    skillsPlugin(),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: true,
        autoStaticPathsDiscovery: true,
        failOnError: true,
        filter: ({ path }) => isPage(path),
      },
      // *.server.* files are kept out of the browser by default; server/ folders are too.
      importProtection: {
        behavior: 'error',
        client: { files: ['**/*.server.*', '**/server/**'] },
      },
    }),
    react(),
  ],
})
