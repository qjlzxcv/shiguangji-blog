export const site = {
  name: 'LIN',
  englishName: 'winter',
  owner: 'LIN',
  motto: '相信记录的力量',
  bio: '认真生活，慢慢记录',
  description: '一个关于生活、阅读与随手记的个人博客。用文字和图片，留住值得回味的时刻。',
  avatar: '/images/avatar.svg',
  heroImage: '/images/hero.svg',
  // 首页社交卡片（可自由增删）
  socials: [
    { name: '关于我', desc: '了解更多', href: '/about/', icon: 'about', tone: 'mint', badge: 'Hello' },
    { name: '博客', desc: '记录生活 / 阅读 / 随想', href: '/articles/', icon: 'blog', tone: 'night', badge: '文章' },
    { name: '归档', desc: '按时间回看所有文字', href: '/archives/', icon: 'archive', tone: 'sky', badge: '时间轴' },
    { name: 'RSS', desc: '订阅每一篇更新', href: '/rss.xml', icon: 'rss', tone: 'peach', badge: '订阅' },
  ],
  // 兴趣/标签快捷入口，对应首页「逛逛」模块
  collections: [
    { name: '生活手记', desc: '日常里的小确幸', href: '/categories/生活/', icon: '☘️', tone: 'mint' },
    { name: '读书观影', desc: '读过的书与看过的风景', href: '/categories/阅读/', icon: '📖', tone: 'sky' },
    { name: '随想随笔', desc: '一些不成体系的念头', href: '/categories/随想/', icon: '✨', tone: 'pink' },
    { name: '效率工具', desc: '让日子更顺手的方法', href: '/categories/工具/', icon: '🛠️', tone: 'peach' },
  ],
};

export const navLinks = [
  { label: '首页', href: '/' },
  { label: '文章', href: '/articles/' },
  { label: '归档', href: '/archives/' },
  { label: '关于', href: '/about/' },
];

export const footerText = '用文字与图片，慢慢记录生活。';
