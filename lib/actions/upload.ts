'use server'
import { signUpload } from '@/lib/storage'
import type { ActionResult } from '@/lib/content/errors'
import { checkFile, IMAGE_TYPES, UPLOAD_FOLDERS, VIDEO_TYPES } from '@/lib/content/media'
import { guarded } from './guard'

/** Issues a one-time signed URL so the browser uploads straight to storage (no server body-size limit). */
export async function createUpload(input: { type: string; size: number; folder: string }): Promise<ActionResult<{ uploadUrl: string; publicUrl: string }>> {
  return guarded(async () => {
    const problem = checkFile(input, 'any')
    if (problem || !(input.size > 0)) return { ok: false, message: problem ?? 'This file is empty.' }
    const ext = { ...IMAGE_TYPES, ...VIDEO_TYPES }[input.type as keyof typeof IMAGE_TYPES & keyof typeof VIDEO_TYPES]
    const folder = UPLOAD_FOLDERS.find((f) => f === input.folder) ?? 'sections'

    const key = `${folder}/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`
    return { ok: true, data: await signUpload(key, input.type, input.size) }
  })
}
