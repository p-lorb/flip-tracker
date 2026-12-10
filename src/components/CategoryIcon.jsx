import { Headphones, Keyboard, Mouse, Package, Zap } from 'lucide-react'

const ICONS = {
  mouse: Mouse,
  keyboard: Keyboard,
  keycaps: Keyboard,
  switches: Keyboard,
  headset: Headphones,
  psu: Zap,
}

export default function CategoryIcon({ category, size = 18 }) {
  const Icon = ICONS[(category || '').trim().toLowerCase()] || Package
  return <Icon className="cat-icon" size={size} strokeWidth={1.75} aria-hidden="true" />
}
