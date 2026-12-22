import { createRoot } from 'react-dom/client'
import { connect } from '../common/app-state'
import '../common/base.css'
import './player.css'
import { Player } from './Player'

const [, resume] = await Promise.all([connect(), window.mirage.getResume()])
createRoot(document.getElementById('root')!).render(<Player resume={resume} />)
