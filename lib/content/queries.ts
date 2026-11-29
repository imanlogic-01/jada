import 'server-only'
import { cache } from 'react'
import { db } from '@/lib/db'
import { sectionDefaults, sectionSchemas, isSectionKey, type Sections } from './sections'
import { seoDefaults, seoSchema, type SeoInput, type SeoPath } from './seo'
import type { PostRow } from './posts'
import type { GalleryRow } from './gallery'

// Public reads. Without a database configured (local preview) they fall back to today's copy.
// A real database error is thrown so Next.js keeps serving the last good version of the page.

async function read<T>(what: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query()
  } catch (error) {
    throw new Error(`Could not load ${what}: ${(error as Error).message}`)
  }
}

export const getSections = cache(async (): Promise<Sections> => {
  const sections = structuredClone(sectionDefaults)
  const sql = db()
  if (!sql) return sections
  const rows = await read('site content', () => sql<{ key: string; content: object }[]>`select key, content from jada_sections`)
  for (const row of rows) {
    if (!isSectionKey(row.key)) continue
    // Layer stored content over the defaults so fields added later get a sensible value.
    const parsed = sectionSchemas[row.key].safeParse({ ...sectionDefaults[row.key], ...row.content })
    if (parsed.success) Object.assign(sections, { [row.key]: parsed.data })
    else console.error(`Stored content for "${row.key}" is invalid; using defaults.`, parsed.error.issues)
  }
  return sections
})

export const getPageSeo = cache(async (path: SeoPath): Promise<SeoInput> => {
  const sql = db()
  if (!sql) return seoDefaults[path]
  const [row] = await read('SEO settings', () => sql<{ title: string; description: string; og_image: string | null }[]>`
    select title, description, og_image from jada_page_seo where path = ${path}`)
  if (!row) return seoDefaults[path]
  const parsed = seoSchema.safeParse({ title: row.title, description: row.description, ogImage: row.og_image ?? '' })
  return parsed.success ? parsed.data : seoDefaults[path]
})

export type PostSummary = Pick<PostRow, 'slug' | 'title' | 'excerpt' | 'cover_image' | 'cover_alt' | 'published_at'>

// Visitors only ever see published posts whose publish time has arrived.
export const getPublishedPosts = cache(async (limit?: number): Promise<PostSummary[]> => {
  const sql = db()
  if (!sql) return []
  return read('journal posts', () => sql<PostSummary[]>`
    select slug, title, excerpt, cover_image, cover_alt, published_at from jada_posts
    where status = 'published' and published_at <= now()
    order by published_at desc
    ${limit ? sql`limit ${limit}` : sql``}`)
})

export const getPublishedPost = cache(async (slug: string): Promise<PostRow | null> => {
  const sql = db()
  if (!sql) return null
  const [row] = await read('journal post', () => sql<PostRow[]>`
    select * from jada_posts where slug = ${slug} and status = 'published' and published_at <= now()`)
  return row ?? null
})

export const GALLERY_COLUMNS = ['id', 'kind', 'category', 'image', 'video_url', 'youtube_id', 'caption', 'alt', 'width', 'height', 'position'] as const

export const getGallery = cache(async (limit?: number): Promise<GalleryRow[]> => {
  const sql = db()
  if (!sql) return []
  return read('the gallery', () => sql<GalleryRow[]>`
    select ${sql(GALLERY_COLUMNS)} from jada_gallery order by position
    ${limit ? sql`limit ${limit}` : sql``}`)
})
