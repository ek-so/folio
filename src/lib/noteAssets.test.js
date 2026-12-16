import { describe, it, expect } from 'vitest'
import { assetPath, assetMarkdown, isImageFile } from './noteAssets.js'

const png = { name: 'Screen Shot.png', type: 'image/png' }
const pdf = { name: 'menu (v2).pdf', type: 'application/pdf' }

describe('note assets', () => {
  it('puts a file in .assets of the note\'s own folder', () => {
    expect(assetPath('work/job/note.md', pdf, 1)).toBe('work/job/.assets/menu (v2).pdf')
    expect(assetPath('note.md', pdf, 1)).toBe('.assets/menu (v2).pdf')
  })

  it('gives an image a name of its own, keeping its type', () => {
    expect(assetPath('a/b.md', png, 7)).toBe('a/.assets/image-7.png')
    expect(assetPath('a/b.md', { name: 'image', type: 'image/jpeg' }, 7)).toBe('a/.assets/image-7.jpg')
    expect(isImageFile({ name: 'x.webp', type: '' })).toBe(true)
  })

  it('links an image as an image and any other file by its name, with the path made safe', () => {
    expect(assetMarkdown('a/.assets/image-7.png', png)).toBe('![](.assets/image-7.png)')
    expect(assetMarkdown('a/.assets/menu (v2).pdf', pdf)).toBe('[menu (v2).pdf](.assets/menu%20%28v2%29.pdf)')
  })
})
