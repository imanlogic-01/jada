import 'server-only'
import { requireDb } from '@/lib/db'
import { sectionDefaults, sectionSchemas, type SectionContent, type SectionKey } from './sections'
import { SEO_PAGES, seoDefaults, type SeoInput, type SeoPath } from './seo'
import type { PostRow } from './posts'
import type { BookingRow, BookingStatus } from './booking'
import type { GalleryRow } from './gallery'
import { GALLERY_COLUMNS } from './queries'

// Admin reads. Every caller sits behind the admin layout guard.

async function load<T>(what: string, query: () => Promise<T>): Promise<T> {
  try {
    return await query()
  } catch (error) {
    throw new Error(`Could not load ${what}: ${(error as Error).message}`)
  }
}

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id)

export async function getSectionForEdit<K extends SectionKey>(key: K): Promise<{ content: SectionContent<K>; updatedAt: string | null }> {
  const sql = requireDb()
  const [row] = await load('this section', () => sql<{ content: object; updated_at: string }[]>`select content, updated_at from jada_sections where key = ${key}`)
  if (!row) return { content: sectionDefaults[key], updatedAt: null }
  // Stored content is layered over the defaults so fields added later get a sensible starting value.
  const merged = { ...sectionDefaults[key], ...row.content }
  const parsed = sectionSchemas[key].safeParse(merged)
  const content = (parsed.success ? parsed.data : merged) as SectionContent<K>
  return { content, updatedAt: row.updated_at }
}

export async function getSectionUpdates(): Promise<Partial<Record<SectionKey, string>>> {
  const sql = requireDb()
  const rows = await load('sections', () => sql<{ key: string; updated_at: string }[]>`select key, updated_at from jada_sections`)
  return Object.fromEntries(rows.map((r) => [r.key, r.updated_at]))
}

export async function getSeoForEdit(): Promise<Record<SeoPath, SeoInput & { updatedAt: string | null }>> {
  const sql = requireDb()
  const rows = await load('SEO settings', () => sql<{ path: string; title: string; description: string; og_image: string | null; updated_at: string }[]>`
    select path, title, description, og_image, updated_at from jada_page_seo`)
  return Object.fromEntries(
    SEO_PAGES.map(({ path }) => {
      const row = rows.find((r) => r.path === path)
      return [path, row ? { title: row.title, description: row.description, ogImage: row.og_image ?? '', updatedAt: row.updated_at } : { ...seoDefaults[path], updatedAt: null }]
    }),
  ) as Record<SeoPath, SeoInput & { updatedAt: string | null }>
}

export type PostListItem = Pick<PostRow, 'id' | 'slug' | 'title' | 'status' | 'published_at' | 'updated_at' | 'cover_image'>

export async function listPosts(): Promise<PostListItem[]> {
  const sql = requireDb()
  return load('posts', () => sql<PostListItem[]>`
    select id, slug, title, status, published_at, updated_at, cover_image from jada_posts order by updated_at desc`)
}

export async function getPost(id: string): Promise<PostRow | null> {
  if (!isUuid(id)) return null
  const sql = requireDb()
  const [row] = await load('this post', () => sql<PostRow[]>`select * from jada_posts where id = ${id}`)
  return row ?? null
}

export async function listBookings(status?: BookingStatus): Promise<BookingRow[]> {
  const sql = requireDb()
  return load('booking requests', () => sql<BookingRow[]>`
    select * from jada_bookings ${status ? sql`where status = ${status}` : sql``}
    order by created_at desc limit 200`)
}

export async function getBooking(id: string): Promise<BookingRow | null> {
  if (!isUuid(id)) return null
  const sql = requireDb()
  const [row] = await load('this booking request', () => sql<BookingRow[]>`select * from jada_bookings where id = ${id}`)
  return row ?? null
}

export async function countNewBookings(): Promise<number> {
  const sql = requireDb()
  const [row] = await load('booking requests', () => sql<{ count: number }[]>`select count(*)::int as count from jada_bookings where status = 'new'`)
  return row.count
}

export async function listGallery(): Promise<GalleryRow[]> {
  const sql = requireDb()
  return load('the gallery', () => sql<GalleryRow[]>`select ${sql(GALLERY_COLUMNS)} from jada_gallery order by position`)
}
