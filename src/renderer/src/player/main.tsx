import { createRoot } from 'react-dom/client'
import { connect } from '../common/app-state'
import '../common/base.css'
import { steadyClicks } from '../common/steady-clicks'
import './player.css'
import { Player } from './Player'

steadyClicks()
const [, resume] = await Promise.all([connect(), window.mirage.getResume()])
createRoot(document.getElementById('root')!).render(<Player resume={resume} />)
