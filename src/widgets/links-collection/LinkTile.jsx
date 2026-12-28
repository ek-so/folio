import { Favicon } from '@/components/LinkBadge.jsx'
import { CardTile } from '@/components/ui/card-tile.jsx'
import { PreviewImage, useLinkPreview } from './LinkPreview.jsx'
import { siteIcon } from './linksCollection.js'

// How a link looks as a card: its preview (else its site's icon), title and address. Other props go to CardTile
export default function LinkTile({ link: { href, label }, folder, services, ...props }) {
  const { entry, paths } = useLinkPreview(services, folder, href)
  return (
    <CardTile
      media={entry ? <PreviewImage key={entry.sha} sha={entry.sha} /> : (
        <span className="flex aspect-video w-full items-center justify-center bg-background">
          {paths && <Favicon key={href} href={href} src={siteIcon(href)} className="size-8 object-contain" />}
        </span>
      )}
      side
      title={<><span className="block truncate font-medium">{label}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{href}</span></>}
      {...props}
    />
  )
}
