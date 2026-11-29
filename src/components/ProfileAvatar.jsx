import { UserCircle } from '@phosphor-icons/react'
import { Avatar, AvatarImage, AvatarFallback } from './ui/avatar.jsx'

// The signed-in user's GitHub picture (`src`, the account's avatar address, kept with the user on signing in), round, in
// place of Profile's icon; the plain icon until it loads, offline, or when there's none
export default function ProfileAvatar({ src, className }) {
  return (
    <Avatar className={className}>
      {src && <AvatarImage src={src} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback><UserCircle className="size-full" /></AvatarFallback>
    </Avatar>
  )
}
