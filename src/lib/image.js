// Shrink an uploaded photo to a JPEG data URL. Keeps requests small and storage light.
export async function fileToJpeg(file, maxSide = 2048, quality = 0.88) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    return drawScaled(img, maxSide, quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not load image'))
    img.src = src
  })
}

export function drawScaled(img, maxSide, quality = 0.88) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.round(img.naturalWidth * scale)
  const h = Math.round(img.naturalHeight * scale)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  return { dataUrl: c.toDataURL('image/jpeg', quality), width: w, height: h }
}

// Copy a remote render into a data URL so it survives after the provider's link expires.
export async function toDataUrl(url) {
  if (url.startsWith('data:')) return url
  try {
    const res = await fetch(url)
    if (!res.ok) return url
    const blob = await res.blob()
    return await new Promise((resolve) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result)
      r.onerror = () => resolve(url)
      r.readAsDataURL(blob)
    })
  } catch {
    return url
  }
}

// Shop logo for the printed quote: PNG (keeps transparency), at most 600 px, small enough to
// live in the settings row.
export async function fileToLogo(file, maxSide = 600) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const w0 = img.naturalWidth || 600
    const h0 = img.naturalHeight || 200
    const scale = Math.min(1, maxSide / Math.max(w0, h0))
    const c = document.createElement('canvas')
    c.width = Math.round(w0 * scale)
    c.height = Math.round(h0 * scale)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
