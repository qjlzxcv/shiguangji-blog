export const site = {
  name: 'winter',
  englishName: 'winter',
  owner: 'winter',
  motto: '最近爱过',
  bio: '认真生活，慢慢记录',
  description: '个人的碎碎念，甚至可能部署不起来只有我自己能看到',
  avatar: '/images/avatar.svg',
  heroImage: '/images/hero.svg',
  bannerImage: '/images/banner-demon-slayer.jpg',
  // 首页社交卡片（可自由增删）
  socials: [
    { name: '关于我', desc: '了解更多', href: '/about/', icon: 'about', tone: 'mint', badge: 'Hello' },
    { name: '博客', desc: '记录生活 / 阅读 / 随想', href: '/articles/', icon: 'blog', tone: 'night', badge: '文章' },
    { name: '归档', desc: '按时间回看所有文字', href: '/archives/', icon: 'archive', tone: 'sky', badge: '时间轴' },
  ],
  // 兴趣/标签快捷入口，对应首页「逛逛」模块
  collections: [
    { name: '生活手记', desc: '日常里的小确幸', href: '/categories/生活/', icon: 'clover', tone: 'mint' },
    { name: '读书观影', desc: '读过的书与看过的风景', href: '/categories/阅读/', icon: 'book', tone: 'sky' },
    { name: '随想随笔', desc: '一些不成体系的念头', href: '/categories/随想/', icon: 'sparkles', tone: 'pink' },
    { name: '效率工具', desc: '让日子更顺手的方法', href: '/categories/工具/', icon: 'wrench', tone: 'peach' },
  ],
};

export const navLinks = [
  { label: '首页', href: '/' },
  { label: '文章', href: '/articles/' },
  { label: '归档', href: '/archives/' },
  { label: '关于', href: '/about/' },
];

export const footerText = '用文字与图片，慢慢记录生活。';
