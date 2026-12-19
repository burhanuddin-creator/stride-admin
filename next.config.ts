import type { NextConfig } from 'next';

/**
 * Stride admin — Phase 1 UI demonstration.
 * There is deliberately no API base URL, rewrite or proxy here: Phase 1 never talks to api.stridephysical.com.
 */
const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          // The admin must never be indexed, even once it is deployed.
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
