// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { captureLinkPreview } from './captureLinkPreview.js'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test('captures one scaled JPEG frame and stops sharing the tab', async () => {
  const stop = vi.fn()
  const track = { getSettings: () => ({ displaySurface: 'browser' }), stop }
  const getDisplayMedia = vi.fn().mockResolvedValue({
    getVideoTracks: () => [track],
    getTracks: () => [track],
  })
  vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia } })
  vi.spyOn(HTMLVideoElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get').mockReturnValue(1920)
  vi.spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get').mockReturnValue(1080)
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage })
  const image = new Blob([], { type: 'image/jpeg' })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(image))

  await expect(captureLinkPreview()).resolves.toBe(image)
  expect(getDisplayMedia).toHaveBeenCalledWith({ video: { displaySurface: 'browser' }, audio: false })
  expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLVideoElement), 0, 0, 960, 540)
  expect(stop).toHaveBeenCalledOnce()
})
