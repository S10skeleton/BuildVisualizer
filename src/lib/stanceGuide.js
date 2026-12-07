// Sizing guide for the stance pass: the customer's photo with the new tire drawn where it will sit.
import { loadImage } from './image'

export async function stanceGuide(baseImage, mark, math) {
  if (!mark || !math?.photo) return null
  const img = await loadImage(baseImage)
  const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
  const W = Math.round(img.naturalWidth * scale)
  const H = Math.round(img.naturalHeight * scale)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0, W, H)
  const ground = mark.bottom * H
  const r = (math.photo.tireNew / 100) * H / 2
  const cx = mark.x * W
  ctx.strokeStyle = '#ff6a13'
  ctx.lineWidth = Math.max(3, W / 300)
  ctx.beginPath()
  ctx.arc(cx, ground - r, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx - r * 1.6, ground)
  ctx.lineTo(cx + r * 1.6, ground)
  ctx.stroke()
  return c.toDataURL('image/jpeg', 0.85)
}
