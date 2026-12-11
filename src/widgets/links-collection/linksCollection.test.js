import { expect, test } from 'vitest'
import { collectionLinks } from './linksCollection.js'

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
      { href: 'https://example.com/', label: 'A site', hostname: 'example.com' },
      { href: 'https://example.com/property', label: 'example.com', hostname: 'example.com' },
      { href: 'https://example.org/article', label: 'example.org', hostname: 'example.org' },
    ],
    missing: 1,
  })
})
