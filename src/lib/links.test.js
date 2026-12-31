import { describe, it, expect } from 'vitest'
import { repoLink } from './markdown.js'
import { extractLinks, buildIndex, rewriteLinks, suggestFix, retargetLink, unlinked, missingNotePath, fixCandidates, resolveSymlink, SYMLINK_MODE, typedLink, linkTargets } from './links.js'

const files = {
  'Life/Packing.md': {}, 'Life/Trip.md': {}, 'Travel/Italy.md': {}, 'img/My Pic.png': {},
}
const move = (from, to) => p => p === from || p.startsWith(from + '/') ? to + p.slice(from.length) : p

describe('links', () => {
  it('finds links outside code, with targets as written', () => {
    const md = 'See [Packing](Packing.md) and ![p](<../img/My Pic.png>).\n`[no](x.md)`\n```\n[no](y.md)\n```\n[ref]: Trip.md\n'
    expect(extractLinks(md).map(l => [l.text, l.target])).toEqual([
      ['Packing', 'Packing.md'], ['p', '../img/My Pic.png'], [null, 'Trip.md'],
    ])
  })

  it('indexes backlinks and broken links', () => {
    const notes = { 'Life/Trip.md': '[Packing](Packing.md) [gone](Old.md) [web](https://x.com)', 'Travel/Italy.md': '[trip](../Life/Trip)' }
    const { backlinks, broken } = buildIndex(notes, files)
    expect(Object.keys(backlinks).sort()).toEqual(['Life/Packing.md', 'Life/Trip.md'])
    expect(backlinks['Life/Trip.md'][0].from).toBe('Travel/Italy.md')
    expect(broken.map(b => b.link.target)).toEqual(['Old.md'])
  })

  it('reads again only the notes that changed, and looks up what they point to anew', () => {
    const memo = new Map()
    const notes = { 'Life/Trip.md': '[Packing](Packing.md)', 'Travel/Italy.md': '[gone](Nowhere.md)' }
    buildIndex(notes, files, memo)
    const kept = memo.get('Life/Trip.md')
    buildIndex({ ...notes, 'Travel/Italy.md': '[trip](../Life/Trip)' }, files, memo)
    expect(memo.get('Life/Trip.md')).toBe(kept) // unchanged: not read again
    expect(buildIndex(notes, { ...files, 'Travel/Nowhere.md': { sha: 'n' } }, memo).broken).toEqual([]) // the target appeared
    expect(buildIndex({ 'Life/Trip.md': notes['Life/Trip.md'] }, files, memo) && [...memo.keys()]).toEqual(['Life/Trip.md'])
  })

  it('rewrites links to a renamed file in the same style, renaming matching link text', () => {
    const text = '[Packing](Packing.md), [list](./Packing#top), [Packing.md](/Life/Packing.md)'
    const out = rewriteLinks(text, 'Life/Trip.md', 'Life/Trip.md', move('Life/Packing.md', 'Life/Gear list.md'), files)
    expect(out).toBe('[Gear list](Gear%20list.md), [list](./Gear%20list#top), [Gear list.md](/Life/Gear%20list.md)')
  })

  it("keeps a moved note's own links working and follows folder renames", () => {
    const out = rewriteLinks('[p](Packing.md) ![x](../img/My%20Pic.png)', 'Life/Trip.md', 'Travel/Trip.md', move('Life/Trip.md', 'Travel/Trip.md'), files)
    expect(out).toBe('[p](../Life/Packing.md) ![x](../img/My%20Pic.png)')
    expect(rewriteLinks('[i](../Travel/Italy.md)', 'Life/Trip.md', 'Life/Trip.md', move('Travel', 'Trips'), files))
      .toBe('[i](../Trips/Italy.md)')
  })

  it('keeps links to names with brackets, renamed again too', () => {
    const [a, b] = ['Life/plan [draft].md', 'Life/odd ].md']
    const once = rewriteLinks('[Packing](Packing.md)', 'Life/Trip.md', 'Life/Trip.md', move('Life/Packing.md', a), files)
    expect(once).toBe('[plan \\[draft\\]](plan%20%5Bdraft%5D.md)')
    const twice = rewriteLinks(once, 'Life/Trip.md', 'Life/Trip.md', move(a, b), { ...files, [a]: {} })
    expect(twice).toBe('[odd \\]](odd%20%5D.md)')
    expect(rewriteLinks(twice, 'Life/Trip.md', 'Life/Trip.md', move(b, 'Life/Packing.md'), { ...files, [b]: {} })).toBe('[Packing](Packing.md)')
    expect(extractLinks('[plan [draft]](x.md) [![pic](p.png)](https://x.com) - [ ] [y](y.md)').map(l => l.target)).toEqual(['x.md', 'p.png', 'y.md'])
    expect(extractLinks(repoLink(a))).toHaveLength(1)
  })

  it('keeps links to names with # ? ( ) or % working', () => {
    for (const name of ['C# notes', 'C#', 'What?', 'x(1)', 'x (1)', '100%']) {
      const to = `Life/${name}.md`
      const after = { ...files, [to]: {} }
      for (const old of ['[p](Packing.md#top)', '[p](<Packing.md>)', '[p](Packing)']) {
        const text = rewriteLinks(old, 'Life/Trip.md', 'Life/Trip.md', move('Life/Packing.md', to), files)
        expect(Object.keys(buildIndex({ 'Life/Trip.md': text }, after).backlinks), text).toEqual([to])
      }
      expect(Object.keys(buildIndex({ 'Life/Trip.md': repoLink(to) }, after).backlinks), name).toEqual([to])
    }
  })

  it('suggests the only file with a broken link\'s name', () => {
    const [l] = extractLinks('[x](Italy.md)')
    expect(suggestFix(l, files)).toBe('Travel/Italy.md')
    expect(retargetLink('[x](Italy.md)', 'Life/Trip.md', l, 'Travel/Italy.md')).toBe('[x](../Travel/Italy.md)')
    expect(suggestFix(l, { ...files, '.archive/2026-11-01/Italy.md': {} })).toBe('Travel/Italy.md')
  })

  it('offers same-name files first, then similar names, never the note itself or hidden files', () => {
    const [l] = extractLinks('[x](Ital)')
    const all = { 'Travel/Italy.md': {}, 'Ital.md': {}, 'Life/Trip.md': {}, '.archive/d/Ital.md': {} }
    expect(fixCandidates(l, 'Life/Trip.md', all)).toEqual(['Ital.md', 'Travel/Italy.md'])
  })

  it('takes a link out, keeping its text', () => {
    const md = 'See [Rome](<Ro me.md> "t") and ![pic](a.png).\n[ref]: gone.md\nend'
    const [rome, pic, ref] = extractLinks(md)
    expect(unlinked(md, rome)).toBe('See Rome and ![pic](a.png).\n[ref]: gone.md\nend')
    expect(unlinked(md, pic)).toBe('See [Rome](<Ro me.md> "t") and pic.\n[ref]: gone.md\nend')
    expect(unlinked(md, ref)).toBe('See [Rome](<Ro me.md> "t") and ![pic](a.png).\nend')
  })

  it('knows where a note would make a broken link work', () => {
    const at = md => missingNotePath('Life/Trip.md', extractLinks(md)[0])
    expect(at('[x](../Ideas/New%20one#top)')).toBe('Ideas/New one.md')
    expect(at('[x](Plan.md)')).toBe('Life/Plan.md')
    expect(at('[x](pic.png)')).toBe(null)
    expect(at('[x](../.folio/views)')).toBe(null)
  })
})

describe('symlinks', () => {
  const tree = {
    'notes/a.md': {}, 'docs/guide/x.md': {},
    'link.md': { mode: SYMLINK_MODE }, 'notes/hop.md': { mode: SYMLINK_MODE },
  }
  it('resolves a link to a file, a folder, or another link', () => {
    expect(resolveSymlink('notes/l.md', 'a.md', tree)).toEqual({ kind: 'note', path: 'notes/a.md' })
    expect(resolveSymlink('notes/g', '../docs/guide', tree)).toEqual({ kind: 'folder', path: 'docs/guide' })
    expect(resolveSymlink('link.md', 'notes/hop.md', tree, { 'notes/hop.md': 'a.md' })).toEqual({ kind: 'note', path: 'notes/a.md' })
  })
  it('flags links outside the repo or to nothing', () => {
    expect(resolveSymlink('a', '/etc/hosts', tree)).toEqual({ error: 'outside' })
    expect(resolveSymlink('notes/a', '../../x', tree)).toEqual({ error: 'outside' })
    expect(resolveSymlink('a', 'gone.md', tree)).toEqual({ error: 'missing' })
  })
})

describe('links inside code', () => {
  it('skips mixed fences and double-backtick spans', () => {
    const md = '~~~\n```\n[a](x.md)\n~~~\n``[b](x.md)`` and [c](x.md)\n'
    expect(extractLinks(md).map(l => l.text)).toEqual(['c'])
  })
})

describe('typing a link', () => {
  it('finds [[ and the query up to the caret, taking in a closing ]]', () => {
    expect(typedLink('See [[pla', 9)).toEqual({ from: 4, to: 9, query: 'pla' })
    expect(typedLink('See [[pla]] now', 9)).toEqual({ from: 4, to: 11, query: 'pla' })
    expect(typedLink('See [[pla\nn', 11)).toBe(null)
    expect(typedLink('See [x](y) pla', 14)).toBe(null)
  })

  it('ranks name starts, then names, then paths; skips itself and hidden files', () => {
    const paths = ['a/Plan.md', 'b/My plan.md', 'plans/x.md', 'Note.md', '.folio/plan.json', 'c/.gitkeep']
    expect(linkTargets(paths, 'plan', 'Note.md')).toEqual(['a/Plan.md', 'b/My plan.md', 'plans/x.md'])
    expect(linkTargets(paths, '', 'Note.md')).toEqual(['a/Plan.md', 'b/My plan.md', 'plans/x.md'])
  })

  it('offers folders after files that match as well, an exact name first, never one a note of its name hides', () => {
    const paths = ['Trips/Rome/plan.md', 'Rome food.md', 'Work.md', 'Work/x.md', '.archive/Rome/y.md']
    const folders = ['Trips', 'Trips/Rome', 'Work', '.archive', '.archive/Rome']
    const find = query => linkTargets(paths, query, 'Note.md', 8, folders)
    expect(find('ro')).toEqual(['Rome food.md', 'Trips/Rome', 'Trips/Rome/plan.md'])
    expect(find('rome')).toEqual(['Trips/Rome', 'Rome food.md', 'Trips/Rome/plan.md'])
    expect(find('work')).toEqual(['Work.md', 'Work/x.md'])
  })
})
