import { allowSiteIcons } from '@/lib/siteIcons.js'
import { siteIcon } from './linksCollection.js'
import { blobSha } from '@/lib/github.js'
import { COLLECTION_PREVIEWS_DIR } from '@/lib/viewsConfig.js'

// Start loading even if the new card is in a collapsed group. Saving never waits for the site.
export function preloadSiteIcon(href) {
  if (!allowSiteIcons()) return
  const image = new Image()
  image.referrerPolicy = 'no-referrer'
  image.src = siteIcon(href)
}

// The normalized URL is the same key wherever it appears in the repository.
export async function previewPaths(folder, href) {
  const name = `link-preview-${await blobSha(href)}.jpg`
  return {
    saved: `${COLLECTION_PREVIEWS_DIR}/${name}`,
    legacy: `${folder ? folder + '/' : ''}.assets/${name}`,
  }
}

export async function captureLinkPreview() {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false })
  const video = document.createElement('video')
  let timer
  try {
    if (stream.getVideoTracks()[0]?.getSettings().displaySurface !== 'browser') {
      throw new Error('Select a browser tab to capture a preview.')
    }
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    await Promise.race([
      video.play(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('The browser tab did not provide an image.')), 5000)
      }),
    ])
    if (!video.videoWidth || !video.videoHeight) throw new Error('The browser tab did not provide an image.')
    return previewJpeg(video, video.videoWidth, video.videoHeight)
  } finally {
    clearTimeout(timer)
    stream.getTracks().forEach(track => track.stop())
    video.srcObject = null
  }
}

function previewJpeg(source, width, height) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 960 / Math.max(width, height))
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Couldn’t create the preview image.')), 'image/jpeg', 0.85)
  })
}

export async function uploadedPreview(file) {
  if (!file?.type.startsWith('image/')) throw new Error('Choose an image file.')
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    await image.decode()
    return await previewJpeg(image, image.naturalWidth, image.naturalHeight)
  } catch (cause) {
    throw new Error('Couldn’t read this image. Try a PNG or JPEG.', { cause })
  } finally {
    URL.revokeObjectURL(image.src)
  }
}
