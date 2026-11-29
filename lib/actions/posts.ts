'use server'
import { revalidatePath } from 'next/cache'
import { isUniqueViolation, requireDb } from '@/lib/db'
import { postSchema } from '@/lib/content/posts'
import { sanitizePostHtml } from '@/lib/content/sanitize'
import { fieldErrors, type ActionResult } from '@/lib/content/errors'
import { guarded } from './guard'

function revalidateJournal(...slugs: (string | null | undefined)[]) {
  revalidatePath('/') // homepage journal panel
  revalidatePath('/journal')
  revalidatePath('/sitemap.xml')
  for (const slug of new Set(slugs)) if (slug) revalidatePath(`/journal/${slug}`)
}

export async function savePost(id: string | null, input: unknown): Promise<ActionResult<{ id: string; slug: string; updatedAt: string }>> {
  return guarded(async () => {
    const parsed = postSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: 'Some fields need attention.', errors: fieldErrors(parsed.error) }
    const post = parsed.data
    const sql = requireDb()

    const row = {
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      body_html: sanitizePostHtml(post.bodyHtml),
      cover_image: post.cover.src || null,
      cover_alt: post.cover.src ? post.cover.alt : '',
      status: post.status,
      published_at: post.publishedAt ? new Date(post.publishedAt).toISOString() : null,
      seo_title: post.seoTitle || null,
      seo_description: post.seoDescription || null,
    }

    let previousSlug: string | null = null
    if (id) {
      const [existing] = await sql<{ slug: string }[]>`select slug from jada_posts where id = ${id}`
      if (!existing) return { ok: false, message: 'This post no longer exists. It may have been deleted.' }
      previousSlug = existing.slug
    }

    let data: { id: string; slug: string; updated_at: string }
    try {
      ;[data] = id
        ? await sql<(typeof data)[]>`update jada_posts set ${sql(row)} where id = ${id} returning id, slug, updated_at`
        : await sql<(typeof data)[]>`insert into jada_posts ${sql(row)} returning id, slug, updated_at`
    } catch (error) {
      if (isUniqueViolation(error)) return { ok: false, message: 'Some fields need attention.', errors: { slug: 'Another post already uses this web address' } }
      throw error
    }

    revalidateJournal(data.slug, previousSlug)
    revalidatePath('/admin/journal')
    return { ok: true, data: { id: data.id, slug: data.slug, updatedAt: data.updated_at } }
  })
}

export async function deletePost(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const [deleted] = await requireDb()<{ slug: string }[]>`delete from jada_posts where id = ${id} returning slug`
    revalidateJournal(deleted?.slug)
    revalidatePath('/admin/journal')
    return { ok: true }
  })
}
