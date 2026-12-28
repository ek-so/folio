import { expect, test } from 'vitest'
import { collectionLinks, hasLink, withWritten, writtenLink, linkText, withLinkEdited, withoutLink, parseCollection, writeCollection, destinationRows, filterLinks, collapseKeys, groupLinks, webLink, withLink, dropTarget, withLinkMoved } from './linksCollection.js'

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
  const root = groupLinks([a, d, e, f, g])
  expect(root.files).toEqual([{ file: 'z.md', links: [d] }])
  expect(root.children.map(dir => dir.group)).toEqual(['a', 'b'])
  expect(root.children[0].files).toEqual([{ file: 'a/n.md', links: [e] }])
  expect(root.children[1].children).toEqual([
    { group: 'b/c', files: [{ file: 'b/c/l.md', links: [g] }, { file: 'b/c/m.md', links: [a, f] }], children: [] },
  ])
})

test('folders share a parent with its own notes and collapse together', () => {
  const root = groupLinks(['obs/nightshift', 'obs', 'obs/onboarding-home'].map(group => ({ group, file: group + '/a.md' })))
  expect(root.children[0].children.map(dir => dir.group)).toEqual(['obs/nightshift', 'obs/onboarding-home'])
  expect(collapseKeys(root, new Set(['d:obs']))).toEqual([])
  expect(collapseKeys(root, new Set())).toEqual([
    'd:obs', 'f:obs/a.md', 'd:obs/nightshift', 'f:obs/nightshift/a.md', 'd:obs/onboarding-home', 'f:obs/onboarding-home/a.md',
  ])
})

test('reads a web address from typed text', () => {
  expect(webLink(' https://example.com/a ')).toBe('https://example.com/a')
  expect(webLink('example.com/x')).toBe('https://example.com/x')
  expect(webLink('ftp://example.com')).toBeNull()
  expect(webLink('two words.com')).toBeNull()
  expect(webLink('localhost')).toBeNull()
  expect(webLink('')).toBeNull()
})

test('adds a link as a list item at the end of a note', () => {
  expect(withLink('# Title\n\nText\n', 'https://a.com/')).toBe('# Title\n\nText\n- https://a.com/\n')
  expect(withLink('- https://b.com/\n\n', 'https://a.com/')).toBe('- https://b.com/\n- https://a.com/\n')
  expect(withLink('', 'https://a.com/')).toBe('- https://a.com/\n')
})

test('lists where a link can go: notes, then New note, then subfolders', () => {
  const entries = { 'r/b.md': {}, 'r/a.md': {}, 'r/s/c.md': {}, 'r/_x/d.md': {}, 'r/link.md': { mode: '120000' }, 'r/pic.png': {}, 'o/e.md': {} }
  expect(destinationRows('r', entries, ['r', 'r/s', 'r/_x', 'o', 'r/t'])).toEqual([
    { kind: 'file', path: 'r/a.md', depth: 0 },
    { kind: 'file', path: 'r/b.md', depth: 0 },
    { kind: 'new', path: 'r', depth: 0 },
    { kind: 'folder', path: 'r/s', depth: 0 },
    { kind: 'file', path: 'r/s/c.md', depth: 1 },
    { kind: 'new', path: 'r/s', depth: 1 },
    { kind: 'folder', path: 'r/t', depth: 0 },
    { kind: 'new', path: 'r/t', depth: 1 },
  ])
})

test('filters links by every word in their title, address, note or folder', () => {
  const links = [
    { href: 'https://a.com/x', label: 'Alpha site', file: 'work/ideas.md', group: 'work' },
    { href: 'https://b.org/', label: 'b.org', file: 'home.md', group: '' },
  ]
  expect(filterLinks(links, '')).toBe(links)
  expect(filterLinks(links, 'ALPHA')).toEqual([links[0]])
  expect(filterLinks(links, 'b.org home')).toEqual([links[1]])
  expect(filterLinks(links, 'work ideas')).toEqual([links[0]])
  expect(filterLinks(links, 'alpha home')).toEqual([])
})

test('reads the closed accordions of a collection, none when missing', () => {
  expect(parseCollection('{"folder":"a","closed":["d:x",3,"f:y.md"]}')).toEqual({ folder: 'a', hiddenPaths: [], hidden: [], closed: ['d:x', 'f:y.md'] })
  expect(parseCollection('{"folder":"a"}').closed).toEqual([])
})

test('a collection of one note reads only that note, and keeps its note, not a folder', () => {
  const notes = { 'a/one.md': 'https://one.com', 'a/two.md': 'https://two.com' }
  const entries = { 'a/one.md': {}, 'a/two.md': {} }
  expect(collectionLinks('a', entries, notes, 'a/two.md').links.map(link => link.href)).toEqual(['https://two.com/'])
  expect(parseCollection('{"file":"a/two.md","folder":"x"}')).toEqual({ file: 'a/two.md', folder: 'a', hiddenPaths: [], hidden: [], closed: [] })
  const written = {}
  writeCollection({ write: (path, text) => { written.text = text } }, 'id', { file: 'a/two.md', folder: 'a', hidden: [], closed: [] })
  expect(JSON.parse(written.text)).toEqual({ file: 'a/two.md', hidden: [], closed: [] })
})

test('removes a link from a note’s body: its whole line when it stands alone, else just the link', () => {
  const text = '# T\n\n- https://a.com/\n- [Site](https://b.com/x)\n- keep https://a.com/ here\n\nSee [B](https://b.com/x) too.\n'
  expect(withoutLink(text, 'https://a.com/')).toBe('# T\n\n- [Site](https://b.com/x)\n- keep  here\n\nSee [B](https://b.com/x) too.\n')
  expect(withoutLink(text, 'https://b.com/x')).toBe('# T\n\n- https://a.com/\n- keep https://a.com/ here\n\nSee  too.\n')
  expect(withoutLink('---\nurl: https://a.com/\n---\ntext', 'https://a.com/')).toBe('---\nurl: https://a.com/\n---\ntext')
})

test('writes a link with or without a title', () => {
  expect(linkText('https://a.com/')).toBe('https://a.com/')
  expect(linkText('https://a.com/', ' My [site] ')).toBe('[My \\[site\\]](https://a.com/)')
  expect(withLink('# T\n', 'https://a.com/', 'Alpha')).toBe('# T\n- [Alpha](https://a.com/)\n')
})

test('gives a link a title, changes it, or takes it off', () => {
  const text = '- https://a.com/\n- [Old](https://a.com/)\n- <https://a.com/>\n- https://b.com/\n---\n'
  expect(withLinkEdited(text, 'https://a.com/', 'New')).toBe('- [New](https://a.com/)\n- [New](https://a.com/)\n- [New](https://a.com/)\n- https://b.com/\n---\n')
  expect(withLinkEdited('- [Old](https://a.com/)\n', 'https://a.com/', '')).toBe('- https://a.com/\n')
})

test('finds a link as written, to move it as it is', () => {
  const text = '---\nurl: https://p.com/\n---\n- [My site](https://a.com/)\n- <https://b.com/>\n'
  expect(writtenLink(text, 'https://a.com/')).toBe('[My site](https://a.com/)')
  expect(writtenLink(text, 'https://b.com/')).toBe('<https://b.com/>')
  expect(writtenLink(text, 'https://p.com/')).toBeNull()
  expect(hasLink(text, 'https://a.com/')).toBe(true)
  expect(hasLink(text, 'https://z.com/')).toBe(false)
  expect(withWritten('# T\n', '[My site](https://a.com/)')).toBe('# T\n- [My site](https://a.com/)\n')
})

test('edits a link’s address along with its title', () => {
  expect(withLinkEdited('- [Old](https://a.com/)\n- https://a.com/\n', 'https://a.com/', 'New', 'https://c.com/x')).toBe('- [New](https://c.com/x)\n- [New](https://c.com/x)\n')
  expect(withLinkEdited('- [Old](https://a.com/)\n', 'https://a.com/', '', 'https://c.com/')).toBe('- https://c.com/\n')
})

test('collapse all includes nested notes but ignores their open state under closed folders', () => {
  const groups = groupLinks([{ group: '', file: 'a.md' }, { group: 'b', file: 'b/c.md' }])
  expect(collapseKeys(groups, new Set(['d:b']))).toEqual(['f:a.md', 'd:b', 'f:b/c.md'])
  expect(collapseKeys(groups, new Set(['f:a.md', 'd:b']))).toEqual([])
  expect(collapseKeys(groups, new Set(['f:a.md', 'f:b/c.md']))).toContain('d:b')
})

test('hidden paths exclude descendants before URL deduplication and preserve sibling folders', () => {
  const notes = { 'a/sub/x.md': 'https://x.org', 'a/y.md': 'https://y.org', 'ab/x.md': 'https://x.org' }
  const { hiddenPaths } = parseCollection(JSON.stringify({ folder: '', hiddenPaths: ['a/sub/', 'a/y.md'] }))
  const { links } = collectionLinks('', notes, notes, undefined, hiddenPaths)
  expect(links.map(link => link.file)).toEqual(['ab/x.md'])
})

test('a dragged link lands in the innermost note or folder, never in its own folder', () => {
  const target = (kind, path) => ({ kind, path })
  const [a, sub, note] = [target('folder', 'a'), target('folder', 'a/sub'), target('file', 'a/sub/x.md')]
  expect(dropTarget([a, note, sub], 'y.md')).toBe(note)
  expect(dropTarget([a, sub], 'a/y.md')).toBe(sub)
  expect(dropTarget([a, sub], 'a/sub/x.md')).toBeNull()
  expect(dropTarget([a, sub, note], 'a/sub/x.md')).toBe(note)
  expect(dropTarget([], 'y.md')).toBeNull()
})

test('moves a link next to another in its note, with the item, line or section it is written in', () => {
  const [a, b, c] = ['https://a.com/', 'https://b.com/', 'https://c.com/']
  const list = `---\ntags:\n  - x\nurl: https://p.com/\n---\n# T\n\n- [A](${a}) good\n  - why\n- ${b}\n\n## More\n\n- ${c}\n\nEnd\n`
  expect(withLinkMoved(list, a, b, true)).toBe(`---\ntags:\n  - x\nurl: https://p.com/\n---\n# T\n\n- ${b}\n- [A](${a}) good\n  - why\n\n## More\n\n- ${c}\n\nEnd\n`)
  expect(withLinkMoved(list, b, c)).toBe(list.replace(`- ${b}\n`, '').replace(`- ${c}`, `- ${b}\n- ${c}`))
  expect(withLinkMoved(list, a, 'https://p.com/')).toBeNull()
  expect(withLinkMoved(`${a}\n${b}\n${c}\n\nEnd\n`, c, a)).toBe(`${c}\n${a}\n${b}\n\nEnd\n`)
  expect(withLinkMoved(`${a}\n\n${b}\n\n- ${c}\n`, c, a)).toBe(`- ${c}\n\n${a}\n\n${b}\n`)
  expect(withLinkMoved(`## [A](${a})\n\nabout a\n\n## [B](${b})\n\nabout b\n`, a, b, true)).toBe(`## [B](${b})\n\nabout b\n\n## [A](${a})\n\nabout a\n`)
  expect(withLinkMoved(`See ${a} and ${b}\n`, a, b, true)).toBeNull()
  expect(withLinkMoved(`| x |\n|---|\n| ${a} |\n| ${b} |\n`, a, b, true)).toBeNull()
  expect(withLinkMoved(`- ${a}\n- ${b}\n\n${c}\n`, c, a)).toBeNull()
})
