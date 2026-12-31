import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

// Date badges leave out this year (dateLabel): the tests' dates are read as of another year, so they keep theirs
beforeAll(() => { vi.useFakeTimers({ now: new Date(2030, 0, 1), toFake: ['Date'] }) })
afterAll(() => { vi.useRealTimers() })
import { withOldFlagRenamed, renderBlocks, keptSpaces, tapOffset, taskOffsets, taskProgress, linkSpans, linkMarkdown, replaceLink, repoLink, listsIn, moveListItem, moveBlock, continueList, highlightMarkdown, keyLines, renderInline, splitImageAlt, imageSpans, withImageWidth, dateSpans, withItemTag, itemTag, noteTags, withTick, importantTexts, taggedTexts, removeListItem, removeBlock } from './markdown.js'

describe('markdown', () => {
  it('tags each block with its source range', () => {
    const md = '# Title\n\nSome **bold** text.\n'
    const html = renderBlocks(md)
    const starts = [...html.matchAll(/data-src="(\d+)" data-len="(\d+)"/g)].map(m => md.slice(+m[1], +m[1] + +m[2]))
    expect(starts).toEqual(['# Title\n\n', 'Some **bold** text.\n'])
  })

  it('renders --- under text as a divider, with offsets matching the note', () => {
    const md = 'a\nb\n---\n- [ ] one\n'
    const html = renderBlocks(md)
    expect(html).toContain('<p>a<br>b</p>')
    expect(html).toContain('<hr>')
    const blocks = [...html.matchAll(/data-src="(\d+)" data-len="(\d+)"/g)].map(m => md.slice(+m[1], +m[1] + +m[2]))
    expect(blocks).toEqual(['a\nb\n', '---\n', '- [ ] one\n'])
    expect(renderBlocks('Title\n===\n')).toContain('<h1>Title</h1>')
  })

  it('reads markdown inside HTML as everywhere else, its links and dates where the source has them', () => {
    const md = '<details><summary>### **Plan** 12 Dec 2026</summary>\n- one [x](a.md)\n</details>\n\n<div>*hi*</div>\n\n<pre>**raw**</pre>\n'
    const html = renderBlocks(md)
    expect(html).toContain('<summary><h3><strong>Plan</strong> <time')
    expect(html).toMatch(/<ul>\s*<li>one <a href="a.md">x<\/a><\/li>\s*<\/ul>\s*<\/details>/)
    expect(html).toContain('<div><em>hi</em></div>')
    expect(html).toContain('<pre>**raw**</pre>')
    expect(linkSpans(md).map(s => md.slice(s.start, s.end))).toEqual(['[x](a.md)'])
    expect(dateSpans(md).map(s => md.slice(s.start, s.end))).toEqual(['12 Dec 2026'])
  })

  it('keeps a <details> accordion in one block', () => {
    const md = '<details>\n<summary>More</summary>\n\n- [ ] **one**\n\n</details>\n\nAfter\n'
    const html = renderBlocks(md)
    const blocks = [...html.matchAll(/data-src="(\d+)" data-len="(\d+)"/g)].map(m => md.slice(+m[1], +m[1] + +m[2]))
    expect(blocks).toEqual(['<details>\n<summary>More</summary>\n\n- [ ] **one**\n\n</details>\n\n', 'After\n'])
    expect(html).toMatch(/<details\s[\s\S]*<strong>one<\/strong>[\s\S]*<\/details>/)
  })

  it('maps each accordion to its own source, including nested accordions in a CRLF note', () => {
    const inner = '<details><summary>Inner</summary>\r\n\r\nWords\r\n\r\n</details>'
    const outer = `<details><summary>Outer</summary>\r\n\r\n${inner}\r\n</details>`
    const sibling = '<details><summary>Other</summary>\r\n\r\nMore\r\n\r\n</details>'
    const md = `Before\r\n\r\n${outer}\r\n\r\n${sibling}\r\n\r\nAfter`
    const html = renderBlocks(md)
    const ranges = [...html.matchAll(/data-accordion-start="(\d+)" data-accordion-end="(\d+)"/g)]
    expect(ranges.map(([, start, end]) => md.slice(Number(start), Number(end)))).toEqual([outer, inner, sibling])
  })

  it('finds only the checkbox opening each task item', () => {
    const raw = '- [ ] see [x] here\n  1. [X] b\n> - [ ] c\n'
    expect(taskOffsets(raw).map(i => raw[i])).toEqual([' ', 'X', ' '])
    expect(taskOffsets(raw)[0]).toBe(3)
  })

  it('counts a note\'s ticked tasks, outside front matter and code', () => {
    const md = '---\nlist:\n  - [x] no\n---\n- [x] a\n- [ ] b\n  - [X] c\n```\n- [x] code\n```\n'
    expect(taskProgress(md)).toEqual({ done: 2, total: 3 })
    expect(taskProgress('no tasks')).toEqual({ done: 0, total: 0 })
  })

  it('finds every link with its source range', () => {
    const md = '---\nu: https://x.io\n---\nSee [the **docs**](https://a.io) and https://b.io.\n\n| [c][r] |\n|-|\n| ![i](p.png) |\n\n[r]: notes/c.md\n'
    const spans = linkSpans(md)
    expect(spans.map(s => md.slice(s.start, s.end))).toEqual(['[the **docs**](https://a.io)', 'https://b.io', '[c][r]'])
    expect(spans.map(s => [s.label, s.href, s.bare])).toEqual([['the **docs**', 'https://a.io', false], ['https://b.io', 'https://b.io', true], ['c', 'notes/c.md', false]])
  })

  it('writes and removes links', () => {
    expect(linkMarkdown('Docs', ' https://a.io ')).toBe('[Docs](https://a.io)')
    expect(linkMarkdown('', 'https://a.io', true)).toBe('https://a.io')
    expect(linkMarkdown('', 'https://a.io', false)).toBe('[https://a.io](https://a.io)')
    expect(linkMarkdown('My note', 'notes/my note.md')).toBe('[My note](<notes/my note.md>)')
    expect(repoLink('notes/My note.md')).toBe('[My note](</notes/My note.md>)')
    expect(repoLink('docs')).toBe('[docs](/docs)')
    const md = 'See [a](https://a.io) here'
    const [span] = linkSpans(md)
    expect(replaceLink(md, span, '[b](https://b.io)')).toBe('See [b](https://b.io) here')
    expect(replaceLink(md, span, '')).toBe('See here')
    expect(replaceLink('[a](x) end', linkSpans('[a](x) end')[0], '')).toBe('end')
  })

  it('finds list items and their nested lists', () => {
    const md = '- [ ] a\n  more a\n  - a1\n  - a2\n- [x] b\n\n- c\n* d\n'
    const lists = listsIn(md)
    expect(lists.map(l => l.items.map(i => md.slice(i.start, i.end)))).toEqual([
      ['- [ ] a\n  more a\n  - a1\n  - a2\n', '- [x] b\n\n', '- c\n'],
      ['  - a1\n', '  - a2\n'],
      ['* d\n'],
    ])
    expect(listsIn('3) x\n4) y').map(l => [l.ordered, l.first, l.items.length])).toEqual([[true, 3, 2]])
    expect(lists[0].items.map(i => i.word)).toEqual(['a', 'b', 'c'])
    expect(listsIn('- [ ] **Fix** [the docs](u)\n')[0].items[0].word).toBe('Fix')
  })

  it('moves a list item with its sub-items, renumbering an ordered list', () => {
    const md = '- a\n  - a1\n- b\n- c'
    expect(moveListItem(md, listsIn(md), [0, 0], [0, 2], true)).toBe('- b\n- c\n- a\n  - a1')
    expect(moveListItem(md, listsIn(md), [0, 2], [0, 0])).toBe('- c\n- a\n  - a1\n- b')
    expect(moveListItem(md, listsIn(md), [0, 1], [0, 1], true)).toBe(md)
    const ol = '1. one\n2. two\n3. three\n'
    expect(moveListItem(ol, listsIn(ol), [0, 2], [0, 0])).toBe('1. three\n2. one\n3. two\n')
    const loose = '- a\n\n- b\n\n- c\n'
    expect(moveListItem(loose, listsIn(loose), [0, 2], [0, 0])).toBe('- c\n\n- a\n\n- b\n')
  })

  it('moves a list item into another list, taking its marker and indent', () => {
    const md = '# A\n\n- a1\n- a2\n\n# B\n\n1. b1\n2. b2\n'
    const lists = listsIn(md)
    expect(moveListItem(md, lists, [0, 0], [1, 1], true)).toBe('# A\n\n- a2\n\n# B\n\n1. b1\n2. b2\n3. a1\n')
    expect(moveListItem(md, lists, [1, 1], [0, 0])).toBe('# A\n\n- b2\n- a1\n- a2\n\n# B\n\n1. b1\n')
    const nested = '- a\n  - a1\n- b\n'
    expect(moveListItem(nested, listsIn(nested), [0, 1], [1, 0])).toBe('- a\n  - b\n  - a1\n')
    expect(moveListItem(nested, listsIn(nested), [0, 0], [1, 0])).toBe(nested)
  })

  it('renders smart-punctuated dashes as a divider', () => {
    expect(renderBlocks('a\n\n—-\n\nb')).toContain('<hr>')
    expect(renderBlocks('a\n—-\nb')).toContain('<hr>')
    expect(renderBlocks('x — y')).not.toContain('<hr>')
    expect(renderBlocks('—')).not.toContain('<hr>')
  })

  it('renders GitHub alerts as titled callouts', () => {
    const html = renderBlocks('> [!WARNING]\n> Mind the **gap**.')
    expect(html).toContain('class="callout callout-warning"')
    expect(html).toContain('<p class="callout-title">Warning</p>')
    expect(html).toContain('Mind the <strong>gap</strong>.')
    expect(html).not.toContain('[!WARNING]')
    expect(renderBlocks('> plain quote')).not.toContain('callout')
  })

  it('maps a tap to the same occurrence and letter of the word', () => {
    const raw = 'a cat and a **cat** here'
    // rendered "a cat and a cat here", tap inside the second "cat" after "c"
    expect(tapOffset(raw, 'a cat and a c', 'at here')).toBe(raw.indexOf('**cat**') + 3)
    expect(tapOffset(raw, 'a c', 'at and a cat here')).toBe(3)
    expect(tapOffset(raw, 'a cat and ', ' ')).toBe(0)
  })
})

describe('highlightMarkdown', () => {
  it('greys out the locked properties of the front matter only', () => {
    const html = highlightMarkdown('---\ndate: 4 Nov 2026\ntags:\n  - a\nrepeat: weekly\n# note\n...\ndate: in the text', ['date', 'repeat'])
    expect(html).toContain('<span class="text-muted-foreground/50">date: 4 Nov 2026</span>')
    expect(html).toContain('<span class="text-muted-foreground/50">repeat: weekly</span>')
    expect(html).not.toContain('muted-foreground/50">tags')
    expect(html).not.toContain('muted-foreground/50">  - a')
    expect(html).not.toContain('muted-foreground/50"># note')
    expect(html).not.toContain('muted-foreground/50">date: in the text')
    expect(keyLines('---\ndate:\n  - 4 Nov 2026\ntags: a\n---\n', ['date'])).toEqual([1, 2]) // with its list lines
    expect(keyLines('---\ndate: 4 Nov 2026\nno closing line', ['date'])).toEqual([]) // not front matter
  })

  it('styles markdown without changing the text', () => {
    const md = '# Title\nSee [docs](a.md), **bold** and *it* <u>u</u> snake_case_name'
    const html = highlightMarkdown(md)
    const text = html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    expect(text).toBe(md + ' ')
    expect(html).toContain('<span class="text-primary-ink">[docs](a.md)</span>')
    expect(html).toContain('<span class="font-bold">**bold**</span>')
    expect(html).toContain('<span class="italic">*it*</span>')
    expect(html).not.toContain('<span class="italic">_case_</span>')
    expect(highlightMarkdown('[docs(a.md)')).not.toContain('text-primary-ink')
  })

  it('shows the dates of one line as date spots, not in code', () => {
    expect(renderInline('Call on **17.10.2026 2pm**, not `2026-10-17`')).toBe('Call on <strong><time class="date-spot" datetime="2026-10-17T14:00" data-label="17 Oct 2026, 14:00" data-raw="17.10.2026 2pm"></time></strong>, not <code>2026-10-17</code>')
  })

  it('shows dates as date spots, not in code or links', () => {
    const html = renderBlocks('| When | What |\n|---|---|\n| 2025-03-18 | due **17.10.2026 2pm**, not `2025-05-01` or 2025-02-30 or [2025-06-01](a.md) |\n\n- Oct 17, 2026\n')
    const spots = [...html.matchAll(/<time class="date-spot" datetime="([\dT:-]+)" data-label="([^"]+)"/g)].map(m => [m[1], m[2]])
    expect(spots).toEqual([['2025-03-18', '18 Mar 2025'], ['2026-10-17T14:00', '17 Oct 2026, 14:00'], ['2026-10-17', '17 Oct 2026']])
  })
})

describe('continueList', () => {
  const enter = (text, at = text.length) => continueList(text, at)
  it('continues bullets, numbers and tasks', () => {
    expect(enter('- a')).toEqual({ from: 3, to: 3, insert: '\n- ' })
    expect(enter('  * a')).toEqual({ from: 5, to: 5, insert: '\n  * ' })
    expect(enter('x\n9. a')).toMatchObject({ insert: '\n10. ' })
    expect(enter('- [x] done')).toMatchObject({ insert: '\n- [ ] ' })
  })
  it('ends the list on an empty item', () => {
    expect(enter('a\n- ')).toEqual({ from: 2, to: 4, insert: '' })
    expect(enter('- [ ] ')).toEqual({ from: 0, to: 6, insert: '' })
  })
  it('leaves other Enters alone', () => {
    expect(enter('plain')).toBeNull()
    expect(enter('- a', 1)).toBeNull() // cursor inside the marker
    expect(enter('-a')).toBeNull()
  })

  it('reads and writes an image\'s width in its alt text', () => {
    expect(splitImageAlt('photo|300')).toEqual({ alt: 'photo', width: 300 })
    expect(splitImageAlt('photo | 300x200')).toEqual({ alt: 'photo', width: 300 })
    expect(splitImageAlt('a|b')).toEqual({ alt: 'a|b', width: null })
    const md = 'Text\n\n![one](a.png) and ![two|120](b.png "t")\n\n```\n![no](c.png)\n```\n'
    const spans = imageSpans(md)
    expect(spans).toHaveLength(2)
    expect(withImageWidth(md, spans[0], 200)).toContain('![one|200](a.png)')
    expect(withImageWidth(md, spans[1], 300)).toContain('![two|300](b.png "t")')
    expect(withImageWidth(md, spans[1], null)).toContain('![two](b.png "t")')
  })
})

describe('spaces as written', () => {
  it('keeps runs of spaces and a line\'s opening spaces', () => {
    expect(keptSpaces('F          G', false)).toBe('F' + '\u00a0'.repeat(9) + ' G')
    expect(keptSpaces('  Am', true)).toBe('\u00a0\u00a0Am')
    expect(keptSpaces(' a b', false)).toBe(' a b')
  })
  it('gives a block the blank lines written after it, past the first', () => {
    const html = renderBlocks('D5 C5\n\n\n\n**Verse 1**\n\nNext\n')
    expect(html).toContain('data-len="5" style="--gap-lines: 3"')
    expect(html.match(/--gap-lines/g)).toHaveLength(1)
    // A blanked-out title line isn't a blank line of the note's
    const text = 'Intro\n\n      \n\nBody\n' // '# Plan' blanked at 7..13
    expect(renderBlocks(text, { start: 7, end: 13 })).not.toContain('--gap-lines')
    expect(renderBlocks(text)).toContain('--gap-lines: 3')
  })
})

describe('list gaps', () => {
  it('marks only the items a blank line follows', () => {
    const html = renderBlocks('- a\n- b\n\n\n- c\n- d\n')
    expect(html.match(/<li class="gap-after"/g)).toHaveLength(1)
    expect(html).toContain('<li class="gap-after" style="--gap-lines: 2"><p>b</p>')
    expect(renderBlocks('- a\n\n- b\n')).toContain('--gap-lines: 1"')
    expect(renderBlocks('- a\n- b\n')).not.toContain('gap-after')
  })
})

describe('moveBlock', () => {
  const blocksOf = md => [...renderBlocks(md).matchAll(/data-src="(\d+)" data-len="(\d+)"/g)].map(m => ({ start: +m[1], end: +m[1] + +m[2] }))
  it('moves a block, keeping what lies between blocks in place', () => {
    const md = '# Title\n\nOne.\n\n- a\n- b\n\nTwo.\n'
    expect(moveBlock(md, blocksOf(md), 3, 1)).toBe('# Title\n\nTwo.\n\nOne.\n\n- a\n- b\n')
    expect(moveBlock(md, blocksOf(md), 1, 4)).toBe('# Title\n\n- a\n- b\n\nTwo.\n\nOne.\n')
  })
  it('keeps a blank line next to a moved block, so paragraphs never merge', () => {
    const md = '# Title\nOne.\n\nTwo.'
    expect(moveBlock(md, blocksOf(md), 2, 0)).toBe('Two.\n\n# Title\n\nOne.')
    const out = moveBlock(md, blocksOf(md), 2, 0)
    expect(blocksOf(out)).toHaveLength(3)
  })
  it('moves a heading with its section, and never merges two lists into a loose one', () => {
    const md = '# Title\n\n## A\n- a1\n- a2\n\n## B\n- b1\n- b2\n\n### B sub\ntext\n\n## C\nc\n'
    const out = moveBlock(md, blocksOf(md), 3, 1) // ## B above ## A
    expect(out).toBe('# Title\n\n## B\n- b1\n- b2\n\n### B sub\ntext\n\n## A\n- a1\n- a2\n\n## C\nc\n')
    expect(renderBlocks(out)).not.toContain('<li><p>')
    expect(moveBlock(md, blocksOf(md), 3, 4)).toBe(md) // inside its own section
    const lists = '- a\n- b\n\nText.\n\n- c\n'
    expect(moveBlock(lists, blocksOf(lists), 2, 1)).toBe('- a\n- b\n- c\n\nText.\n')
  })
  it('leaves the front matter and link definitions alone', () => {
    const md = '---\ntags: [a]\n---\nOne [x].\n\n[x]: https://a.b\n\nTwo.\n'
    const out = moveBlock(md, blocksOf(md), 1, 0)
    expect(out).toBe('---\ntags: [a]\n---\nTwo.\n\n[x]: https://a.b\n\nOne [x].\n')
  })
})

describe('Important', () => {
  const note = '- [ ] one\n- [ ] ==Important== two\n- three'
  it('tags an item, replaces its tag, and takes it off when picked again', () => {
    expect(withItemTag(note, 0, 'Important')).toBe('- [ ] ==Important== one\n- [ ] ==Important== two\n- three')
    expect(withItemTag(note, note.indexOf('- [ ] ==Im'), 'Important')).toBe('- [ ] one\n- [ ] two\n- three')
    expect(withItemTag(note, note.indexOf('- [ ] ==Im'), 'Later')).toBe('- [ ] one\n- [ ] ==Later== two\n- three')
    expect(withItemTag(note, note.indexOf('- three'), ' N/A ')).toBe('- [ ] one\n- [ ] ==Important== two\n- ==N/A== three')
    expect(withItemTag(note, 0, null)).toBe(note)
  })
  it('knows an item\'s tag and the tags a note uses, Important first', () => {
    expect(itemTag(note, note.indexOf('- [ ] ==Im'))).toBe('Important')
    expect(itemTag(note, 0)).toBe(null)
    expect(noteTags('- ==Later== a\n- b ==Done== ==Later==\n- ==Important== c\n```\n==Code==\n```')).toEqual(['Important', 'Later', 'Done'])
  })
  it('knows the flagged items and their texts, in the note\'s order', () => {
    expect(importantTexts(note)).toEqual(['two'])
    expect(importantTexts('- ==Important== x\n- [ ] y\n- [x] ==Important== z')).toEqual(['x', 'z'])
    expect(importantTexts('- [ ] one')).toEqual([])
  })
  it('comes off when the item is ticked', () => {
    expect(withTick(note, note.indexOf('[ ] ==Im') + 1, true)).toBe('- [ ] one\n- [x] two\n- three')
    expect(withTick(note, 3, true)).toBe('- [ ] one'.replace('[ ]', '[x]') + '\n- [ ] ==Important== two\n- three')
  })
  it('shows as a tag spot before the text', () => {
    expect(renderBlocks(note)).toContain('<span class="tag-spot" data-tag="Important"></span>two')
  })
  it('shows any ==tag== as a spot, anywhere in the text, and the card lists items opening with another one', () => {
    expect(renderBlocks('- ==N/A== Tanya\n- a ==Done== b')).toContain('<span class="tag-spot" data-tag="N/A"></span>Tanya')
    expect(renderBlocks('- a ==Done== b')).toContain('a <span class="tag-spot" data-tag="Done"></span>b')
    expect(taggedTexts('- ==N/A== Tanya\n- ==Important== x\n- plain ==Done==\n- [ ] ==Up next== Do it ==now==\n- ==Empty==')).toEqual(['Tanya', 'Do it now'])
  })
})

describe('removing', () => {
  it('removes a list item with its sub-items and numbers the rest again', () => {
    const t = '1. a\n2. b\n3. c'
    expect(removeListItem(t, listsIn(t), [0, 0])).toBe('1. b\n2. c')
    expect(removeListItem(t, listsIn(t), [0, 2])).toBe('1. a\n2. b')
    const nested = '- a\n  - sub\n- b'
    expect(removeListItem(nested, listsIn(nested), [0, 0])).toBe('- b')
  })
  it('removes a block, a heading with its section', () => {
    const t = '# A\n\ntext\n\n## B\n\nmore\n\n# C\n\nlast'
    let at = 0
    const blocks = ['# A', 'text', '## B', 'more', '# C', 'last'].map(b => {
      const start = t.indexOf(b, at)
      at = start + b.length
      return { start, end: at }
    })
    expect(removeBlock(t, blocks, 0)).toBe('# C\n\nlast')
    expect(removeBlock(t, blocks, 2)).toBe('# A\n\ntext\n\n# C\n\nlast')
    expect(removeBlock(t, blocks, 5)).toBe('# A\n\ntext\n\n## B\n\nmore\n\n# C')
  })
})

describe('withOldFlagRenamed', () => {
  it('renames the old flag on list items, not in code or front matter, and keeps the rest', () => {
    const text = '---\ntitle: - ==Up next== x\n---\n- ==Up next== plan\n  - [ ] ==Up next== sub\n- plain ==Up next== mid\n\n```\n- ==Up next== code\n```\n'
    expect(withOldFlagRenamed(text)).toBe('---\ntitle: - ==Up next== x\n---\n- ==Important== plan\n  - [ ] ==Important== sub\n- plain ==Up next== mid\n\n```\n- ==Up next== code\n```\n')
    expect(withOldFlagRenamed('- ==Important== a')).toBe('- ==Important== a')
  })
})

describe('properties under the title', () => {
  const md = '# T\n\n---\nstatus: a\n---\n\nOne.\n\nTwo.\n'
  const spans = text => [...renderBlocks(text).matchAll(/data-src="(\d+)" data-len="(\d+)"/g)].map(m => ({ start: +m[1], end: +m[1] + +m[2] }))

  it('aren\'t rendered as text, nor as blank lines', () => {
    const html = renderBlocks(md)
    expect(html).not.toContain('<hr>')
    expect(html).not.toContain('status')
    expect(html).not.toContain('--gap-lines')
    expect(spans(md).map(b => md.slice(b.start, b.end).trim())).toEqual(['# T', 'One.', 'Two.'])
    expect(renderBlocks(md, { start: 0, end: 3 })).not.toMatch(/<h1>|<hr>|status/)
  })

  it('stay properties when blocks move or go', () => {
    expect(moveBlock(md, spans(md), 2, 1)).toBe('# T\n\n---\nstatus: a\n---\n\nTwo.\n\nOne.\n')
    expect(moveBlock(md, spans(md), 2, 0)).toBe('---\nstatus: a\n---\nTwo.\n\n# T\n\nOne.\n')
    expect(moveBlock(md, spans(md), 1, 1)).toBe(md)
    expect(removeBlock(md, spans(md), 1)).toBe('# T\n\n---\nstatus: a\n---\n\nTwo.\n')
    expect(removeBlock(md, spans(md), 0)).toBe('---\nstatus: a\n---\n\n')
  })

  it('stay locked in the editor while a line is being typed', () => {
    expect(keyLines(md, ['status'])).toEqual([3])
    expect(keyLines(md.replace('status: a\n', 'status: a\npri\n'), ['status'])).toEqual([3])
  })
})
