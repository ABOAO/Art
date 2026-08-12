import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/config/env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // 個人化與後台頁面不需要被索引
        disallow: ['/api/', '/admin', '/dashboard', '/lottery', '/result', '/analyzing', '/mock/'],
      },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
