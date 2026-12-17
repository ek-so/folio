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
      { href: 'https://example.com/', label: 'A site', hostname: 'example.com', group: '' },
      { href: 'https://example.com/property', label: 'example.com', hostname: 'example.com', group: '' },
      { href: 'https://example.org/article', label: 'example.org', hostname: 'example.org', group: 'sub' },
    ],
    missing: 1,
  })
})

test('groups links by the subfolder of their first note, the folder’s own first', () => {
  const link = (href, group) => ({ href, label: href, hostname: 'x', group })
  expect(groupLinks([link('a', 'b/c'), link('d', ''), link('e', 'a'), link('f', 'b/c')])).toEqual([
    { group: '', links: [link('d', '')] },
    { group: 'a', links: [link('e', 'a')] },
    { group: 'b/c', links: [link('a', 'b/c'), link('f', 'b/c')] },
  ])
})
