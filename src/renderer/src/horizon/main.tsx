import type { ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { connect, useApp } from '../common/app-state'
import '../common/base.css'
import { steadyClicks } from '../common/steady-clicks'
import '../songs/songs.css'
import '../common/big-view.css'
import { Sliver } from '../sliver/Sliver'
import '../sliver/sliver.css'
import './horizon.css'
import { Horizon } from './Horizon'

/** One window, two looks. The main process moves it the same way for both. */
function BigView(): ReactElement {
  const { settings } = useApp()
  return settings.bigView === 'horizon' ? <Horizon /> : <Sliver />
}

steadyClicks()
await connect()
createRoot(document.getElementById('root')!).render(<BigView />)
