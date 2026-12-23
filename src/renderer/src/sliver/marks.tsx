import type { ReactElement } from 'react'

/** Sharp versions of the main buttons. Their bars lean like the glass around them. */
const MARKS = {
  play: 'M7 4.500 20 12 7 19.500Z',
  pause: 'M9.200 4 5.800 20h3.600L12.800 4ZM16.200 4l-3.400 16h3.600L19.800 4Z',
  prev: 'M20 5.500 9.500 12 17 18.500ZM7.900 5.500 5.100 18.500h2.100L10 5.500Z',
  next: 'M7 5.500 14.500 12 4 18.500ZM16.800 5.500 14 18.500h2.100L18.900 5.500Z'
} as const

export const Mark = ({ name }: { name: keyof typeof MARKS }): ReactElement => (
  <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
    <path d={MARKS[name]} />
  </svg>
)
