// @ts-check
// `@type` JSDoc annotations allow editor autocompletion and type checking
// (when paired with `@ts-check`).
// There are various equivalent ways to declare your Docusaurus config.
// See: https://docusaurus.io/docs/api/docusaurus-config

import {themes as prismThemes} from 'prism-react-renderer';

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Knowledge Base',
  tagline: 'Everything your team needs to know, in one place',
  favicon: 'img/favicon.ico',

  // Future flags, see https://docusaurus.io/docs/api/docusaurus-config#future
  future: {
    v4: true, // Improve compatibility with the upcoming Docusaurus v4
  },

  // Production address of this site on GitHub Pages.
  // If you rename the repository, update baseUrl and projectName too.
  url: 'https://tanphanvt.github.io',
  baseUrl: '/knowledge-base/',

  // GitHub Pages deployment config, used by `npm run deploy`.
  organizationName: 'tanphanvt',
  projectName: 'knowledge-base',

  // Use directory indexes and trailing-slash URLs on GitHub Pages.
  // GitHub Pages redirects extensionless folder URLs to this form.
  trailingSlash: true,

  onBrokenLinks: 'throw',

  // Owner decision (2026-12-11): the repository is public and holds internal
  // infrastructure documentation (private IPs, hostnames, admin usernames,
  // production runbooks). Keep the site out of search-engine indexes.
  // Adds <meta name="robots" content="noindex, nofollow"> to every page.
  noIndex: true,

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  // Mermaid diagrams inside documents. The sti diagrams use mermaid fences.
  markdown: {
    mermaid: true,
  },

  themes: [
    '@docusaurus/theme-mermaid',
    // Offline search: the index is built into the static files, so it needs
    // no account and no server. Shortcut: Ctrl+K (Cmd+K on macOS).
    [
      '@easyops-cn/docusaurus-search-local',
      /** @type {import("@easyops-cn/docusaurus-search-local").PluginOptions} */
      ({
        // A filename hash avoids query-string redirects in static servers.
        hashed: 'filename',
        language: ['en'],
        indexBlog: false, // no blog in this site
        // Required because noIndex is true: without this the plugin drops
        // every page from the index and site search returns nothing.
        forceIgnoreNoIndex: true,
        highlightSearchTermsOnTargetPage: true,
        searchResultLimits: 8,
      }),
    ],
  ],

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          sidebarPath: './sidebars.js',
          // "Edit this page" links point at the source branch:
          editUrl:
            'https://github.com/tanphanvt/knowledge-base/edit/main/',
        },
        blog: false, // knowledge base: no blog
        theme: {
          customCss: './src/css/custom.css',
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      // Replace with your project's social card
      image: 'img/docusaurus-social-card.jpg',
      colorMode: {
        respectPrefersColorScheme: true,
      },
      navbar: {
        title: 'Knowledge Base',
        logo: {
          alt: 'Knowledge Base Logo',
          src: 'img/logo.svg',
        },
        items: [
          {
            type: 'docSidebar',
            sidebarId: 'docsSidebar',
            position: 'left',
            label: 'Docs',
          },
          {
            href: 'https://github.com/tanphanvt/knowledge-base',
            label: 'GitHub',
            position: 'right',
          },
        ],
      },
      footer: {
        style: 'dark',
        links: [
          {
            title: 'Docs',
            items: [
              {
                label: 'Welcome',
                to: '/docs/intro',
              },
              {
                label: 'Adding a page',
                to: '/docs/how-to/adding-a-page',
              },
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} Knowledge Base. Built with Docusaurus.`,
      },
      prism: {
        theme: prismThemes.github,
        darkTheme: prismThemes.dracula,
      },
    }),
};

export default config;