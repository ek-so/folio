import { describe, it, expect } from 'vitest'
import { allCommitFiles, blobSha, encodeText, toBase64 } from './github.js'

describe('blobs', () => {
  it('computes the same sha as git', async () => {
    // git hash-object of "hello\n"
    expect(await blobSha('hello\n')).toBe('ce013625030ba8dba906f756967f9e9ca394464a')
  })

  it('encodes UTF-8 text as base64', () => {
    expect(encodeText('é ✓')).toBe(Buffer.from('é ✓').toString('base64'))
  })

  it('encodes large binary files as base64', () => {
    const bytes = Uint8Array.from({ length: 100000 }, (_, i) => i % 256)
    expect(toBase64(bytes)).toBe(Buffer.from(bytes).toString('base64'))
  })
})

describe('commit file pagination', () => {
  it('includes later pages in order', async () => {
    const files = await allCommitFiles(async page => ({
      data: { files: [{ filename: String(page) }] },
      headers: { link: page === 1 ? '<next>; rel="next"' : '<prev>; rel="prev"' },
    }))
    expect(files.map(f => f.filename)).toEqual(['1', '2'])
  })

  it('rejects potentially truncated commits before undo', async () => {
    await expect(allCommitFiles(async () => ({ data: { files: Array(3000) }, headers: {} }))).rejects.toThrow('omitted')
  })
})
