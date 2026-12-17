import { expect, test } from 'vitest'
import { collectionLinks, groupLinks } from './linksCollection.js'

test('collects distinct web links from a folder’s Markdown body and properties', () => {
  const notes = {
    'reading/list.md': '---\nurl: https://example.com/property\n---\n[A site](https://example.com)\n[Local](other.md)\n`https://example.com/code`',
    'reading/sub/more.md': 'https://example.com/\n<https://example.org/article>',
    'reading/_assets/hidden.md': 'https://example.org/technical',
    'reading-old/outside.md': 'https://example.org/outside',
  }
  const entries = Object.fromEntries([...Object.keys(notes), 'reading/missing.md'].map(path => [path, {}]))

  expect(collectionLinks('reading', entries, notes)).toEqual({
    links: [
      { href: 'https://example.com/', label: 'A site', hostname: 'example.com', group: '', file: 'list.md' },
      { href: 'https://example.com/property', label: 'example.com', hostname: 'example.com', group: '', file: 'list.md' },
      { href: 'https://example.org/article', label: 'example.org', hostname: 'example.org', group: 'sub', file: 'sub/more.md' },
    ],
    missing: 1,
  })
})

test('groups links by the subfolder and note of their first note, the folder’s own first', () => {
  const link = (href, group, file) => ({ href, label: href, hostname: 'x', group, file })
  const [d, e, a, f, g] = [link('d', '', 'z.md'), link('e', 'a', 'a/n.md'), link('a', 'b/c', 'b/c/m.md'), link('f', 'b/c', 'b/c/m.md'), link('g', 'b/c', 'b/c/l.md')]
  expect(groupLinks([a, d, e, f, g])).toEqual([
    { group: '', files: [{ file: 'z.md', links: [d] }] },
    { group: 'a', files: [{ file: 'a/n.md', links: [e] }] },
    { group: 'b/c', files: [{ file: 'b/c/l.md', links: [g] }, { file: 'b/c/m.md', links: [a, f] }] },
  ])
})
