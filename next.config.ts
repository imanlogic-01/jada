import type { NextConfig } from 'next'
import { SITE_URL } from './lib/site/constants'

// Other addresses that serve the production site. They redirect permanently so search engines index one domain.
const OTHER_HOSTS = ['jadaukofficial.com', 'jada-taupe.vercel.app']

// Uploaded images are served from the R2 bucket's public address.
const media = process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL) : null

const nextConfig: NextConfig = {
  agentRules: false,
  images: {
    // Local test storage runs on a private IP, which the image optimiser refuses to fetch.
    unoptimized: process.env.NODE_ENV === 'development',
    remotePatterns: [
      ...(media
        ? [{ protocol: media.protocol.replace(':', '') as 'http' | 'https', hostname: media.hostname, port: media.port, pathname: `${media.pathname.replace(/\/$/, '')}/**` }]
        : []),
      // YouTube thumbnails for gallery videos added by link
      { protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' },
    ],
  },
  async redirects() {
    return OTHER_HOSTS.map((host) => ({
      source: '/:path*',
      has: [{ type: 'host' as const, value: host }],
      destination: `${SITE_URL}/:path*`,
      permanent: true,
    }))
  },
}

export default nextConfig
