import rss from '@astrojs/rss';
import { site } from '../lib/site';
import { allPosts } from '../lib/posts';

export async function GET(context) {
  return rss({
    title: `${site.name} · ${site.motto}`,
    description: site.description,
    site: context.site,
    items: allPosts.map((post) => ({
      title: post.title,
      pubDate: new Date(post.date),
      description: post.excerpt,
      link: `/posts/${post.slug}/`,
      categories: [post.category, ...post.tags],
    })),
    customData: `<language>zh-CN</language>`,
  });
}
