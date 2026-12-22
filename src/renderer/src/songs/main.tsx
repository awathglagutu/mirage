import { createRoot } from 'react-dom/client'
import { connect } from '../common/app-state'
import '../common/base.css'
import './songs.css'
import { Songs } from './Songs'

await connect()
createRoot(document.getElementById('root')!).render(<Songs />)
