'use server'
import { revalidatePath } from 'next/cache'
import { requireDb } from '@/lib/db'
import { isSeoPath, seoSchema } from '@/lib/content/seo'
import { fieldErrors, type ActionResult } from '@/lib/content/errors'
import { guarded } from './guard'

export async function saveSeo(path: string, input: unknown): Promise<ActionResult<{ updatedAt: string }>> {
  return guarded(async () => {
    if (!isSeoPath(path)) return { ok: false, message: 'Unknown page.' }
    const parsed = seoSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: 'Some fields need attention.', errors: fieldErrors(parsed.error) }

    const { title, description, ogImage } = parsed.data
    const [row] = await requireDb()<{ updated_at: string }[]>`
      insert into jada_page_seo (path, title, description, og_image) values (${path}, ${title}, ${description}, ${ogImage || null})
      on conflict (path) do update set title = excluded.title, description = excluded.description, og_image = excluded.og_image
      returning updated_at`

    revalidatePath(path)
    return { ok: true, data: { updatedAt: row.updated_at } }
  })
}
