import { createRoot } from 'react-dom/client'
import { connect } from '../common/app-state'
import '../common/base.css'
import { steadyClicks } from '../common/steady-clicks'
import './songs.css'
import { Songs } from './Songs'

steadyClicks()
await connect()
createRoot(document.getElementById('root')!).render(<Songs />)
