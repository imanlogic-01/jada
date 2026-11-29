import 'server-only'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'

// Images and videos live in a Cloudflare R2 bucket (S3-compatible, no charge for downloads).
// The browser uploads straight to it with a short-lived signed URL, so big videos never pass
// through a Vercel function and its request size limit.

function config() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL } = process.env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_PUBLIC_URL) {
    throw new Error('Uploads are not configured: set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_PUBLIC_URL.')
  }
  return {
    bucket: process.env.R2_BUCKET || 'jada-media',
    publicUrl: R2_PUBLIC_URL.replace(/\/$/, ''),
    client: new S3Client({
      region: 'auto',
      // R2_ENDPOINT is only for local testing against an S3-compatible server.
      endpoint: process.env.R2_ENDPOINT || `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      forcePathStyle: Boolean(process.env.R2_ENDPOINT),
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    }),
  }
}

/**
 * A URL the browser can PUT one file to within 10 minutes. The type and exact size are part of
 * the signature, so the upload is refused if either differs from what the server checked.
 */
export async function signUpload(key: string, contentType: string, size: number) {
  const { client, bucket, publicUrl } = config()
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: size })
  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 600, signableHeaders: new Set(['content-type', 'content-length']) })
  return { uploadUrl, publicUrl: `${publicUrl}/${key}` }
}
