import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Private bucket: files are only reachable through short-lived signed URLs
export const PHOTO_BUCKET = 'flip-photos'
const MAX_SIDE = 1200
const QUALITY = 0.8
const URL_TTL = 12 * 3600 // seconds a signed URL works
const REFRESH_MS = 11 * 3600 * 1000 // ask for a fresh one before it runs out

const bucket = () => supabase.storage.from(PHOTO_BUCKET)

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that photo.")) }
    img.src = url
  })
}

// Shrinks a photo in the browser: at most 1200 px on the long side, JPEG at 0.8
export async function compressImage(file) {
  let src
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    src = await loadImage(file)
  }
  const w = src.width
  const h = src.height
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // transparent PNGs would turn black as JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  src.close?.()
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't prepare that photo."))), 'image/jpeg', QUALITY)
  )
}

const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

// Uploads a compressed photo and returns its path in the bucket
export async function uploadPhoto(blob) {
  const path = `items/${newId()}.jpg`
  const { error } = await bucket().upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw new Error(`Photo upload failed: ${error.message}`)
  return path
}

// Deletes a photo file; a failure here never blocks saving the item
export async function deletePhoto(path) {
  if (!path) return
  await bucket().remove([path]).catch(() => {})
}

// path -> signed URL for every item photo, fetched in one batch and refreshed before they expire
export function usePhotoUrls(items, enabled) {
  const [urls, setUrls] = useState({}) // path -> { url, at }
  useEffect(() => {
    if (!enabled) return undefined
    const now = Date.now()
    const need = [...new Set(items.map((i) => i.photo_path).filter(Boolean))]
      .filter((p) => !urls[p] || now - urls[p].at > REFRESH_MS)
    if (!need.length) return undefined
    let cancelled = false
    bucket().createSignedUrls(need, URL_TTL).then(({ data }) => {
      if (cancelled || !data) return
      setUrls((u) => {
        const next = { ...u }
        for (const d of data) if (d.signedUrl && !d.error) next[d.path] = { url: d.signedUrl, at: now }
        return next
      })
    })
    return () => { cancelled = true }
    // urls is left out on purpose: it is only read to skip paths that are already fresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, enabled])
  return urls
}
