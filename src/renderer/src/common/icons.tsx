import type { ReactElement } from 'react'

const LINES = {
  search: 'M10.5 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 20 20',
  shuffle:
    'M3 6h3.500c5 0 6 12 11 12H21M3 18h3.500c1.700 0 2.900-1.400 3.900-3.200M13.600 9.200C14.600 7.400 15.800 6 17.500 6H21M18.500 3.500 21 6l-2.500 2.500M18.500 15.500 21 18l-2.500 2.500',
  repeat:
    'M4 12V9.500A3.500 3.500 0 0 1 7.500 6H20M17 3l3 3-3 3M20 12v2.500a3.500 3.500 0 0 1-3.500 3.500H4M7 21l-3-3 3-3',
  volume:
    'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500ZM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.300a8 8 0 0 1 0 11.400',
  muted: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500ZM16 9.500l5 5M21 9.500l-5 5',
  tuckRight: 'M4 12h12M11 7l5 5-5 5M20 5v14',
  tuckLeft: 'M20 12H8M13 7l-5 5 5 5M4 5v14',
  queue: 'M4 6h16M4 12h9M4 18h9M18 11v8M14 15h8',
  check: 'M5 12.500l4.500 4.500L19 7',
  more: 'M5.500 12h.01M12 12h.01M18.500 12h.01',
  chevron: 'M6 9.500l6 6 6-6',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  brush:
    'M20 4c-5 2-9 6-10.500 9.500l1.500 1.500C14.500 13.500 18 9 20 4ZM9 14.500c-2.500 0-3.500 1.500-3.500 3 0 1-.5 1.800-1.500 2.500 4 .5 7-1 7-3.500',
  picture: 'M4 5h16v14H4ZM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9h.01',
  dice: 'M5 5h14v14H5ZM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',
  sun: 'M7 15a5 5 0 0 1 10 0M3 15h18M8 19h8M12 4v2.5M4.5 7.5l1.8 1.8M19.500 7.500l-1.800 1.800',
  undo: 'M8 5 4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3',
  bin: 'M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7',
  folder: 'M3.500 6.500h6l2 2.500h9v10h-17Z'
} as const

const SHAPES = {
  play: 'M8 5.200v13.600a1 1 0 0 0 1.500.900l11-6.800a1 1 0 0 0 0-1.800l-11-6.800A1 1 0 0 0 8 5.200Z',
  pause:
    'M7.500 5h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM14.500 5h2a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  prev: 'M19 5.500v13a1 1 0 0 1-1.600.800L8 12.800v5.700a1.200 1.200 0 0 1-2.400 0v-13a1.200 1.200 0 0 1 2.400 0v5.700l9.400-6.500a1 1 0 0 1 1.600.800Z',
  next: 'M5 5.500v13a1 1 0 0 0 1.600.800l9.400-6.500v5.700a1.200 1.200 0 0 0 2.400 0v-13a1.200 1.200 0 0 0-2.400 0v5.700L6.600 4.700A1 1 0 0 0 5 5.500Z'
} as const

export type IconName = keyof typeof LINES | keyof typeof SHAPES

export function Icon({ name, size = 17 }: { name: IconName; size?: number }): ReactElement {
  const solid = name in SHAPES
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? 'currentColor' : 'none'}
      stroke={solid ? 'none' : 'currentColor'}
      strokeWidth={name === 'more' ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={solid ? SHAPES[name as keyof typeof SHAPES] : LINES[name as keyof typeof LINES]} />
    </svg>
  )
}

export function Heart({ on, size = 17 }: { on: boolean; size?: number }): ReactElement {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={on ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
    >
      <path d="M12 20.500S3.500 15.600 3.500 9.400A4.600 4.600 0 0 1 12 7a4.600 4.600 0 0 1 8.500 2.400C20.500 15.600 12 20.500 12 20.500Z" />
    </svg>
  )
}
