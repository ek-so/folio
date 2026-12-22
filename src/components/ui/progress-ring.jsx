// How much of something is done: a 16px ring filled clockwise from the top, then "3/10"; green once all is, as a card's
// checklist bar (NoteCard). `label` says it in words for screen readers. Our own: shadcn's Progress is only a straight bar and Phosphor's
// icons can't show an amount, so the ring is a conic gradient with its middle masked out.
export default function ProgressRing({ done, total, label }) {
  const color = total > 0 && done === total ? 'var(--success)' : 'var(--primary)'
  return (
    <span role="img" aria-label={label} className="inline-flex items-center gap-space-sm">
      <span
        className="size-4 shrink-0 rounded-full [mask-image:radial-gradient(closest-side,transparent_62%,black_68%)]"
        style={{ background: `conic-gradient(${color} ${total ? (done / total) * 100 : 0}%, var(--border) 0)` }}
      />
      <span className="text-sm tabular-nums text-muted-foreground">{done}/{total}</span>
    </span>
  )
}
