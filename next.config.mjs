/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // The public website is plain HTML in /public, served at /, /cattle and /sell.
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/', destination: '/index.html' },
        { source: '/sell', destination: '/sell.html' },
        { source: '/cattle', destination: '/cattle.html' },
        { source: '/merch', destination: '/merch.html' },
      ],
    };
  },
  async headers() {
    return [
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'X-Frame-Options', value: 'DENY' }] },
      { source: '/api/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
    ];
  },
};
export default nextConfig;
