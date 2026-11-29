import { cn } from '@/lib/utils.js'
import { Badge } from './ui/badge.jsx'

// How many reminders came due and aren't dismissed, on Notifications' nav item (the rail's, the phone menu's): a solid red
// badge with a white number, a circle for one digit. Nothing when there are none
export default function NotificationCount({ count, className }) {
  if (!count) return null
  return <Badge className={cn('h-5 min-w-5 justify-center bg-destructive py-0 text-xs text-destructive-foreground', count < 10 ? 'px-0' : 'px-1.5', className)}>{count}</Badge>
}
