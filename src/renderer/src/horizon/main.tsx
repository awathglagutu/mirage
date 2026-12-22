import { createRoot } from 'react-dom/client'
import { connect } from '../common/app-state'
import '../common/base.css'
import '../songs/songs.css'
import './horizon.css'
import { Horizon } from './Horizon'

await connect()
createRoot(document.getElementById('root')!).render(<Horizon />)
