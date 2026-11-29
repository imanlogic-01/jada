'use server'
import { revalidatePath } from 'next/cache'
import { requireDb } from '@/lib/db'
import { GALLERY_COLUMNS } from '@/lib/content/queries'
import { galleryInputToRow, galleryItemSchema, type GalleryRow } from '@/lib/content/gallery'
import { fieldErrors, type ActionResult } from '@/lib/content/errors'
import { guarded } from './guard'

function revalidateGallery() {
  revalidatePath('/') // homepage Visuals row
  revalidatePath('/gallery')
  revalidatePath('/admin/gallery')
}

/** Adds one or more items to the end of the gallery. */
export async function addGalleryItems(inputs: unknown[]): Promise<ActionResult<GalleryRow[]>> {
  return guarded(async () => {
    if (!Array.isArray(inputs) || !inputs.length || inputs.length > 50) return { ok: false, message: 'Add between 1 and 50 items at a time.' }
    const rows = []
    for (const input of inputs) {
      const parsed = galleryItemSchema.safeParse(input)
      if (!parsed.success) return { ok: false, message: Object.values(fieldErrors(parsed.error))[0] ?? 'Invalid item.' }
      rows.push(galleryInputToRow(parsed.data))
    }
    const sql = requireDb()
    const [{ last }] = await sql<{ last: number | null }[]>`select max(position) as last from jada_gallery`
    const start = (last ?? 0) + 1
    const data = await sql<GalleryRow[]>`
      insert into jada_gallery ${sql(rows.map((r, i) => ({ ...r, position: start + i })))}
      returning ${sql(GALLERY_COLUMNS)}`
    revalidateGallery()
    return { ok: true, data }
  })
}

export async function updateGalleryItem(id: string, input: unknown): Promise<ActionResult<GalleryRow>> {
  return guarded(async () => {
    const parsed = galleryItemSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: 'Some fields need attention.', errors: fieldErrors(parsed.error) }
    const sql = requireDb()
    const [data] = await sql<GalleryRow[]>`
      update jada_gallery set ${sql(galleryInputToRow(parsed.data))} where id = ${id} returning ${sql(GALLERY_COLUMNS)}`
    if (!data) return { ok: false, message: 'This item no longer exists.' }
    revalidateGallery()
    return { ok: true, data }
  })
}

export async function deleteGalleryItem(id: string): Promise<ActionResult> {
  return guarded(async () => {
    await requireDb()`delete from jada_gallery where id = ${id}`
    revalidateGallery()
    return { ok: true }
  })
}

/** Swaps an item with its neighbour (direction -1 = earlier, 1 = later). */
export async function moveGalleryItem(id: string, direction: number): Promise<ActionResult> {
  return guarded(async () => {
    const sql = requireDb()
    const items = await sql<{ id: string; position: number }[]>`select id, position from jada_gallery order by position`
    const i = items.findIndex((item) => item.id === id)
    const j = i + (direction < 0 ? -1 : 1)
    if (i < 0 || j < 0 || j >= items.length) return { ok: true }
    const [a, b] = [items[i], items[j]]
    await sql.begin((tx) => [
      tx`update jada_gallery set position = ${b.position} where id = ${a.id}`,
      tx`update jada_gallery set position = ${a.position} where id = ${b.id}`,
    ])
    revalidateGallery()
    return { ok: true }
  })
}
