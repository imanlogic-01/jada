'use server'
import { revalidatePath } from 'next/cache'
import { requireDb } from '@/lib/db'
import { isSectionKey, sectionSchemas } from '@/lib/content/sections'
import { fieldErrors, type ActionResult } from '@/lib/content/errors'
import { guarded } from './guard'

export async function saveSection(key: string, content: unknown): Promise<ActionResult<{ updatedAt: string }>> {
  return guarded(async () => {
    if (!isSectionKey(key)) return { ok: false, message: 'Unknown section.' }
    const parsed = sectionSchemas[key].safeParse(content)
    if (!parsed.success) return { ok: false, message: 'Some fields need attention.', errors: fieldErrors(parsed.error) }

    const sql = requireDb()
    const [row] = await sql<{ updated_at: string }[]>`
      insert into jada_sections (key, content) values (${key}, ${sql.json(parsed.data)})
      on conflict (key) do update set content = excluded.content
      returning updated_at`

    // Menu, footer and socials appear on every public page, so refresh them all.
    revalidatePath('/', 'layout')
    return { ok: true, data: { updatedAt: row.updated_at } }
  })
}
