import { describe, it, expect } from 'vitest'
import { frontMatter, properties, withKeys, withKeysFirst, blankFrontMatter, valueList, noteTitle, withoutKeys, renameKey, keyNameError, withValue, valuesOf, valueColors, withoutValue, countValue, renameValue, withTitle, withNoteTitle, valueActions, copyTitled, titleHeadingSpan, withBlockUnderTitle, MAIN_COLORS, PROPERTY_COLORS } from './frontmatter.js'

describe('front matter', () => {
  it('moves some properties to the top, in order', () => {
    const text = '---\npriority: high\ntags:\n  - a\n  - b\ndate: 4 Nov 2026\ndescription: Hi\n---\n# T\n'
    expect(withKeysFirst(text, ['description', 'date', 'repeat'])).toBe('---\ndescription: Hi\ndate: 4 Nov 2026\npriority: high\ntags:\n  - a\n  - b\n---\n# T\n')
    expect(withKeysFirst('---\nstatus: x\n# when it happens\ndate: 1 Nov 2026\n---\n', ['date'])).toBe('---\n# when it happens\ndate: 1 Nov 2026\nstatus: x\n---\n')
    expect(withKeysFirst('---\nabout: >\n  one\n\n  two\n# when\ndate: 1 Nov 2026\n---\n', ['date'])).toBe('---\n# when\ndate: 1 Nov 2026\nabout: >\n  one\n\n  two\n---\n')
    expect(withKeysFirst('# no front matter\n', ['date'])).toBe('# no front matter\n')
    expect(withKeysFirst('---\n---\n', ['date'])).toBe('---\n---\n')
  })

  it('reads flat keys, lists and quoted values', () => {
    const text = '---\nstatus: In progress\ntags: [a, "b"]\nowners:\n  - Ann\n  - Bo\ndescription:\ntitle: "x: y"\n---\n# Note\n'
    expect(properties(text)).toEqual({ status: 'In progress', tags: ['a', 'b'], owners: ['Ann', 'Bo'], description: '', title: 'x: y' })
  })

  it('needs the block at the very top or under the title, closed', () => {
    expect(frontMatter('# Note\n\nIntro\n\n---\na: 1\n---\n')).toBeNull()
    expect(frontMatter('Intro\n---\na: 1\n---\n')).toBeNull()
    expect(frontMatter('## Part\n---\na: 1\n---\n')).toBeNull()
    expect(frontMatter('# Note\n---\na: 1\n')).toBeNull()
    expect(frontMatter('---\na: 1\n')).toBeNull()
    expect(frontMatter('---\n---\nbody').props).toEqual([])
  })

  it('adds missing keys empty, keeping the rest', () => {
    expect(withKeys('---\na: 1\n---\nbody', ['a', 'description'])).toBe('---\na: 1\ndescription:\n---\nbody')
    expect(withKeys('# Note\n', ['description'])).toBe('---\ndescription:\n---\n# Note\n')
    const same = '---\ndescription: x\n---\n'
    expect(withKeys(same, ['description'])).toBe(same)
    expect(properties(withKeys('# N', ['description', 'due']))).toEqual({ description: '', due: '' })
  })

  it('blanks the block for the preview without moving offsets', () => {
    const text = '---\na: 1\n---\n# Note'
    const blank = blankFrontMatter(text)
    expect(blank.length).toBe(text.length)
    expect(blank.trim()).toBe('# Note')
  })

  it('lists only values worth showing', () => {
    expect(valueList('')).toEqual([])
    expect(valueList(['a', ''])).toEqual(['a'])
    expect(valueList('x')).toEqual(['x'])
  })

  it('finds a note\'s title', () => {
    expect(noteTitle('---\ntitle: From props\n---\n# Heading\n', 'file')).toBe('From props')
    expect(noteTitle('---\ndescription: x\n---\nIntro\n\n# The heading #\n', 'file')).toBe('The heading')
    expect(noteTitle('## Only h2\n', 'file')).toBe('file')
  })

  it('finds the heading its title comes from', () => {
    const text = '---\ns: a\n---\n# Plan\n\nBody\n'
    const { start, end } = titleHeadingSpan(text)
    expect(text.slice(start, end)).toBe('# Plan')
    expect(titleHeadingSpan('---\ntitle: T\n---\n# Plan\n')).toBeNull()
    expect(titleHeadingSpan('No title\n')).toBeNull()
  })

  it('takes no title from a "# line" in fenced code', () => {
    const text = 'Setup:\n```bash\n# install deps\nnpm i\n```\n'
    expect(noteTitle(text, 'file')).toBe('file')
    expect(titleHeadingSpan(text)).toBeNull()
    expect(noteTitle('~~~\n# not\n~~~\n\n# Real\r\n', 'file')).toBe('Real')
    expect(withNoteTitle('```\n# code\n```\n# Old #\n', 'New')).toBe('```\n# code\n```\n# New #\n')
    expect(copyTitled('# Plan\nx\n')).toBe('# Plan (copy)\nx\n')
  })

  it('removes properties with their values', () => {
    expect(withoutKeys('---\na: 1\ntags:\n  - x\n  - y\nb: 2\n---\nbody', ['tags'])).toBe('---\na: 1\nb: 2\n---\nbody')
    expect(withoutKeys('---\ntags: x\n---\n# N\n', ['tags'])).toBe('# N\n')
    const same = '---\na: 1\n---\n'
    expect(withoutKeys(same, ['b'])).toBe(same)
  })

  it('renames a property, keeping its value', () => {
    expect(renameKey('---\nprio: high\ntags: [a]\n---\nprio: body', 'prio', 'priority')).toBe('---\npriority: high\ntags: [a]\n---\nprio: body')
    expect(renameKey('# N', 'a', 'b')).toBe('# N')
  })

  it('accepts only property names it can read back', () => {
    expect(keyNameError('status')).toBeNull()
    expect(keyNameError('due date')).toBeNull()
    for (const bad of ['a:b', '-x', '#x', 'a\nb', ' x']) expect(keyNameError(bad)).not.toBeNull()
    expect(frontMatter(withKeys('', ['due date'])).props).toEqual([{ key: 'due date', value: '' }])
  })

  it('sets a property value, keeping the form it had', () => {
    expect(withValue('---\ntype: regular\nx: 1\n---\nB', 'type', 'recurring')).toBe('---\ntype: recurring\nx: 1\n---\nB')
    expect(withValue('---\ntags: [a, b]\n---\n', 'tags', ['a', 'c'])).toBe('---\ntags: [a, c]\n---\n')
    expect(withValue('---\ntags:\n  - a\n  - b\nx: 1\n---\n', 'tags', ['b'])).toBe('---\ntags:\n  - b\nx: 1\n---\n')
    expect(withValue('---\ntags: [a]\n---\n', 'tags', ['a', 'b, c'])).toBe('---\ntags:\n  - a\n  - b, c\n---\n')
    expect(withValue('---\ntags: [a]\n---\n', 'tags', [])).toBe('---\ntags:\n---\n')
    expect(withValue('---\ntype:\n---\n', 'type', '[x]')).toBe('---\ntype: "[x]"\n---\n')
    expect(withValue('---\r\ntype: a\r\n---\r\n', 'type', 'b')).toBe('---\r\ntype: b\r\n---\r\n')
    expect(withValue('# Note\n', 'type', 'a')).toBe('---\ntype: a\n---\n# Note\n')
    expect(properties(withValue('---\ntitle: "x: y"\n---\n', 'title', 'p: q')).title).toBe('p: q')
  })

  it('collects the values a property has', () => {
    const notes = ['---\nt: b\n---', '---\nt: [a, b]\n---', '---\nu: z\n---', 'plain', '---\nt:\n---']
    expect(valuesOf(notes, 't')).toEqual(['a', 'b'])
  })

  it('gives the values of a property different colors', () => {
    const values = ['regular', 'recurring', 'errand', 'x', 'y', 'z', 'one', 'two', 'three', 'four']
    const colors = valueColors('type', values)
    expect(new Set(colors.values()).size).toBe(10)
    expect(valueColors('type', ['a', 'b', 'c']).get('b')).toBe(valueColors('type', ['b', 'c', 'a']).get('b'))
    expect(valueColors('type', ['a']).get('a')).toBe(valueColors('type', ['a', 'q']).get('a'))
  })

  it('uses the main colors first, then the rest, so more than ten values still differ', () => {
    const values = Array.from({ length: PROPERTY_COLORS }, (_, i) => `v${String(i).padStart(2, '0')}`)
    const main = [...valueColors('type', values.slice(0, MAIN_COLORS)).values()]
    expect(Math.max(...main)).toBeLessThan(MAIN_COLORS)
    expect(new Set(valueColors('type', values).values()).size).toBe(PROPERTY_COLORS)
    expect(valueColors('type', [...values, 'v99']).get('v99')).toBeLessThan(MAIN_COLORS)
  })

  it('takes a value out of a property', () => {
    expect(withoutValue('---\ntype: errand\n---\n', 'type', 'errand')).toBe('---\ntype:\n---\n')
    expect(withoutValue('---\ntype: regular\n---\n', 'type', 'errand')).toBe('---\ntype: regular\n---\n')
    expect(withoutValue('---\ntags: [a, b]\n---\n', 'tags', 'a')).toBe('---\ntags: [b]\n---\n')
    expect(withoutValue('# Note', 'type', 'a')).toBe('# Note')
    expect(countValue(['---\nt: a\n---', '---\nt: [a, b]\n---', '---\nt: b\n---', 'x'], 't', 'a')).toBe(2)
  })

  it('keeps the colors picked for values and gives the others different ones', () => {
    const colors = valueColors('type', ['a', 'b', 'c'], { a: 3, gone: 4 })
    expect(colors.get('a')).toBe(3)
    expect(colors.has('gone')).toBe(false)
    expect(colors.get('b')).not.toBe(3)
    expect(colors.get('c')).not.toBe(3)
  })

  it('renames a value, once in a list', () => {
    expect(renameValue('---\ntype: errand\n---\n', 'type', 'errand', 'chore')).toBe('---\ntype: chore\n---\n')
    expect(renameValue('---\ntype: other\n---\n', 'type', 'errand', 'chore')).toBe('---\ntype: other\n---\n')
    expect(renameValue('---\ntags: [a, b]\n---\n', 'tags', 'a', 'c')).toBe('---\ntags: [c, b]\n---\n')
    expect(renameValue('---\ntags: [a, b]\n---\n', 'tags', 'a', 'b')).toBe('---\ntags: [b]\n---\n')
    expect(renameValue('# Note', 'type', 'a', 'b')).toBe('# Note')
  })

  it('leaves a note alone when a value keeps its name', () => {
    expect(renameValue('---\ntype: "x"\ntags: [a,b]\n---\n', 'type', 'x', 'x')).toBe('---\ntype: "x"\ntags: [a,b]\n---\n')
    const edits = []
    const values = valueActions(['---\ntype: x\n---\n'], (edit, first) => edits.push([edit('---\ntype: "x"\n---\n'), first]), (k, v, c) => `color ${k} ${v} ${c}`)
    values.editValue('type', 'x', 'x', 3)
    expect(edits).toEqual([['---\ntype: "x"\n---\n', 'color type x 3']])
    expect(values.options('type')).toEqual(['x'])
    expect(values.count('type', 'x')).toBe(1)
  })

  it('sets a title, or takes it out when empty', () => {
    expect(withTitle('# A\n', 'Card')).toBe('---\ntitle: Card\n---\n# A\n')
    expect(withTitle('---\ntitle: Card\n---\n# A\n', ' ')).toBe('# A\n')
    expect(withTitle('# A\n', '')).toBe('# A\n')
  })

  it('marks a copy\'s title', () => {
    expect(copyTitled('---\ntitle: Plan\n---\n# Head\n')).toBe('---\ntitle: Plan (copy)\n---\n# Head\n')
    expect(copyTitled('Intro\n# Head #\n## Sub\n')).toBe('Intro\n# Head (copy) #\n## Sub\n')
    expect(copyTitled('no title')).toBe('no title')
  })

  it('reads, moves, sets and removes lists whose items aren\'t indented', () => {
    const t = '---\ntitle: X\ntags:\n- a\n- b\ndate: 1 Nov 2026\n---\nbody\n'
    expect(frontMatter(t).props).toEqual([{ key: 'title', value: 'X' }, { key: 'tags', value: ['a', 'b'] }, { key: 'date', value: '1 Nov 2026' }])
    expect(withKeysFirst(t, ['date'])).toBe('---\ndate: 1 Nov 2026\ntitle: X\ntags:\n- a\n- b\n---\nbody\n')
    expect(withValue(t, 'tags', ['a', 'c'])).toBe('---\ntitle: X\ntags:\n- a\n- c\ndate: 1 Nov 2026\n---\nbody\n')
    expect(withoutKeys(t, ['tags'])).toBe('---\ntitle: X\ndate: 1 Nov 2026\n---\nbody\n')
  })
})

describe('properties under the title', () => {
  const text = '# Note\n\n---\ndescription: How\nlink: https://a.b/\ntags:\n  - x\n---\n\n1. One\n'

  it('reads them', () => {
    expect(properties(text)).toEqual({ description: 'How', link: 'https://a.b/', tags: ['x'] })
    expect(noteTitle(text, 'file')).toBe('Note')
    expect(blankFrontMatter(text)).toHaveLength(text.length)
    expect(blankFrontMatter(text).split(/\s+/).join(' ')).toBe('# Note 1. One ')
  })

  it('leaves text between two dividers alone', () => {
    for (const body of ['Just text', 'a: 1\nand text', '- item', '## Part\na: 1', '']) expect(frontMatter(`# Note\n\n---\n${body}\n---\n\nMore\n`)).toBeNull()
  })

  it('changes them where they are', () => {
    expect(withValue(text, 'description', 'Why')).toBe(text.replace('How', 'Why'))
    expect(withValue(text, 'status', 'done')).toBe(text.replace('  - x\n', '  - x\nstatus: done\n'))
    expect(renameKey(text, 'link', 'url')).toBe(text.replace('link:', 'url:'))
    expect(withKeysFirst(text, ['link'])).toBe('# Note\n\n---\nlink: https://a.b/\ndescription: How\ntags:\n  - x\n---\n\n1. One\n')
    expect(withoutKeys(text, ['tags'])).toBe(text.replace('tags:\n  - x\n', ''))
    expect(withoutKeys('# Note\n---\na: 1\n---\nBody\n', ['a'])).toBe('# Note\nBody\n')
    expect(withNoteTitle(text, 'New')).toBe(text.replace('# Note', '# New'))
  })

  it('goes back under the heading, or on top without one', () => {
    expect(withBlockUnderTitle('# A\n\nB', '---\na: 1\n---\n', '\n')).toBe('# A\n\n---\na: 1\n---\n\nB')
    expect(withBlockUnderTitle('# A', '---\na: 1\n---')).toBe('# A\n---\na: 1\n---')
    expect(withBlockUnderTitle('B\n', '---\na: 1\n---\n')).toBe('---\na: 1\n---\nB\n')
  })
})

describe('withNoteTitle', () => {
  it('changes the heading when the title comes from it', () => {
    expect(withNoteTitle('# Old ##\n\nBody # not\n', 'New')).toBe('# New ##\n\nBody # not\n')
    expect(noteTitle(withNoteTitle('---\nstatus: a\n---\nIntro\n\n# Old\n', 'New'), 'f')).toBe('New')
  })
  it('changes the title property when there is one', () => {
    expect(noteTitle(withNoteTitle('---\ntitle: Old\n---\n# Heading\n', 'New'), 'f')).toBe('New')
    expect(withNoteTitle('---\ntitle: Old\n---\n# Heading\n', 'New')).toContain('# Heading')
  })
  it('adds a title property when there is no heading', () => {
    expect(noteTitle(withNoteTitle('Just text\n', 'New'), 'f')).toBe('New')
  })
})
