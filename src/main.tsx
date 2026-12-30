import { createRoot } from 'react-dom/client'
import './styles.css'
import { App, Guard } from './App'
import { load } from './store/store'
import { fixHeight } from './ui/device'
import { startUpdates } from './ui/update'

fixHeight()
void load().then(() => createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>))
startUpdates()
