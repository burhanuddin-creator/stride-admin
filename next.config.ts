import type { NextConfig } from 'next';

/**
 * Stride admin. The browser talks to the Laravel API directly (NEXT_PUBLIC_API_BASE_URL, credentialed CORS on the API);
 * there is no rewrite or proxy here.
 *
 * Demo mode (NEXT_PUBLIC_DEMO_MODE=true, browser-only sample data) is for local development and tests. It must never be
 * deployed: a Vercel build with it switched on fails here.
 */
if (process.env.NEXT_PUBLIC_DEMO_MODE === 'true' && process.env.VERCEL) {
  throw new Error('NEXT_PUBLIC_DEMO_MODE=true is not allowed on Vercel. Remove it and set NEXT_PUBLIC_API_BASE_URL.');
}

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
