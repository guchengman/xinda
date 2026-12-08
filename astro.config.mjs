import fs from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';

// URL 路径 → 页面自身源文件
function resolveSource(urlPath) {
  const p = urlPath.replace(/^\/+|\/+$/g, '');
  if (p === '') return 'src/pages/index.astro';
  if (p === 'news') return 'src/pages/news/index.astro';
  if (p.startsWith('news/')) return `src/content/${p}.md`;
  if (p.startsWith('lines/')) return 'src/consts/lines.ts';
  return `src/pages/${p}.astro`;
}

// 全站共享源文件：改动会影响所有页面的渲染内容
const SHARED_SOURCES = [
  'src/layouts/Layout.astro',
  'src/consts/company.ts',
  'src/components/Header.astro',
  'src/components/Footer.astro',
  'src/components/MobileBottomNav.astro',
];

function extraSources(urlPath) {
  const p = urlPath.replace(/^\/+|\/+$/g, '');
  const list = [...SHARED_SOURCES];
  if (p === '') list.push('src/components/HomePage.astro');
  if (p.startsWith('lines/')) list.push('src/pages/lines/[slug].astro');
  if (p.startsWith('news/') && p !== 'news') list.push('src/pages/news/[...slug].astro');
  return list;
}

// 读取文章 frontmatter 的 pubDate
function readPubDate(file) {
  try {
    const head = fs.readFileSync(file, 'utf8').slice(0, 1500);
    const m = head.match(/^pubDate:\s*(.+)$/m);
    if (!m) return null;
    const d = new Date(m[1].trim().replace(/^["']|["']$/g, ''));
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

// lastmod = 页面源文件与共享源文件中的最新修改时间；文章页不早于发布日期
function lastmodFor(urlPath) {
  const self = resolveSource(urlPath);
  let latest = null;
  for (const f of [self, ...extraSources(urlPath)]) {
    try {
      const m = fs.statSync(f).mtime;
      if (!latest || m > latest) latest = m;
    } catch {
      // 源文件不存在时跳过
    }
  }
  const pub = self.endsWith('.md') ? readPubDate(self) : null;
  if (pub && (!latest || pub > latest)) latest = pub;
  return latest || new Date();
}

export default defineConfig({
  site: 'https://www.xinda56.cn',
  output: 'static',
  adapter: cloudflare({
    imageService: 'passthrough',
  }),
  integrations: [
    sitemap({
      serialize(item) {
        const urlPath = new URL(item.url).pathname;
        const lastmod = lastmodFor(urlPath);
        return {
          ...item,
          lastmod: lastmod.toISOString().split('T')[0],
        };
      },
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
    server: {
      watch: {
        ignored: ['**/.astro/**', '**/.wrangler/**', '**/node_modules/**', '**/.omc/**'],
      },
    },
  },
});
