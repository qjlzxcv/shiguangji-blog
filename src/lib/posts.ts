import matter from 'gray-matter';
import { marked } from 'marked';

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

export interface Post {
  slug: string;
  title: string;
  date: string;
  category: string;
  tags: string[];
  cover: string;
  excerpt: string;
  featured: boolean;
  draft: boolean;
  html: string;
  toc: TocItem[];
  wordCount: number;
  readingTime: number;
  year: string;
}

export interface CategoryStat {
  name: string;
  count: number;
}

export interface TagStat {
  name: string;
  count: number;
}

const rawFiles = import.meta.glob('../content/posts/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function makeId(text: string, used: Set<string>): string {
  const base = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n++}`;
  }
  used.add(id);
  return id;
}

function buildHtml(markdown: string): { html: string; toc: TocItem[] } {
  const rawHtml = marked.parse(markdown, { gfm: true, breaks: false }) as string;
  const toc: TocItem[] = [];
  const used = new Set<string>();

  let html = rawHtml.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_match, level: string, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, '').trim();
    const id = makeId(text, used);
    toc.push({ id, text, level: Number(level) });
    return `<h${level} id="${escapeAttr(id)}">${inner}<a class="heading-anchor" href="#${escapeAttr(id)}" aria-hidden="true">#</a></h${level}>`;
  });

  html = html.replace(/<img\s+([^>]*?)>/g, (_match, attrs: string) => {
    if (attrs.includes('data-lightbox')) return `<img ${attrs}>`;
    return `<img ${attrs} data-lightbox="gallery" loading="lazy">`;
  });

  return { html, toc };
}

function countWords(text: string): number {
  const plain = text.replace(/```[\s\S]*?```/g, '').replace(/[#>*_`~\[\]()]/g, ' ');
  const cjk = (plain.match(/[\u4e00-\u9fa5]/g) || []).length;
  const latin = (plain.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
  return cjk + latin;
}

function normalizeDate(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  return '2026-01-01';
}

function parsePost(path: string, raw: string): Post {
  const slug = path.split('/').pop()!.replace(/\.md$/, '');
  const { data, content } = matter(raw);
  const { html, toc } = buildHtml(content);
  const date = normalizeDate(data.date);
  const wordCount = countWords(content);

  return {
    slug,
    title: String(data.title || slug),
    date,
    category: String(data.category || '随想'),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    cover: String(data.cover || ''),
    excerpt: String(data.excerpt || content.replace(/[#>*`\-\[\]]/g, '').trim().slice(0, 110) + '…'),
    featured: Boolean(data.featured),
    draft: Boolean(data.draft),
    html,
    toc,
    wordCount,
    readingTime: Math.max(1, Math.round(wordCount / 300)),
    year: date.slice(0, 4),
  };
}

export const allPosts: Post[] = Object.entries(rawFiles)
  .map(([path, raw]) => parsePost(path, raw))
  .filter((post) => !post.draft)
  .sort((a, b) => b.date.localeCompare(a.date));

export const featuredPosts = allPosts.filter((p) => p.featured);

export const categories: CategoryStat[] = (() => {
  const map = new Map<string, number>();
  for (const post of allPosts) {
    map.set(post.category, (map.get(post.category) || 0) + 1);
  }
  return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
})();

export const tags: TagStat[] = (() => {
  const map = new Map<string, number>();
  for (const post of allPosts) {
    for (const tag of post.tags) {
      map.set(tag, (map.get(tag) || 0) + 1);
    }
  }
  return [...map.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
})();

export const totalWords = allPosts.reduce((sum, p) => sum + p.wordCount, 0);

export function getPostBySlug(slug: string): Post | undefined {
  return allPosts.find((p) => p.slug === slug);
}

export function getPostsByCategory(category: string): Post[] {
  return allPosts.filter((p) => p.category === category);
}

export function getPostsByTag(tag: string): Post[] {
  return allPosts.filter((p) => p.tags.includes(tag));
}

export function getAdjacentPosts(slug: string): { prev?: Post; next?: Post } {
  const index = allPosts.findIndex((p) => p.slug === slug);
  if (index === -1) return {};
  return {
    prev: allPosts[index + 1],
    next: allPosts[index - 1],
  };
}

export function getRelatedPosts(post: Post, limit = 3): Post[] {
  return allPosts
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({
      post: p,
      score: (p.category === post.category ? 2 : 0) + p.tags.filter((t) => post.tags.includes(t)).length,
    }))
    .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))
    .slice(0, limit)
    .map((item) => item.post);
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split('-');
  return `${y}.${m}.${d}`;
}
