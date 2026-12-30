import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './styles.css'
import { App, Guard } from './App'
import { getState, load } from './store/store'
import { fixHeight } from './ui/device'
import { toast } from './ui/kit'

fixHeight()
void load().then(() => createRoot(document.getElementById('root')!).render(<Guard><App /></Guard>))
const update = registerSW({
  onNeedRefresh() {
    // Nie mitten im Training neu laden
    const ask = () => (getState().active ? setTimeout(ask, 60000) : toast('Eine neue Version ist da', { label: 'Laden', run: () => void update(true) }))
    ask()
  },
  onRegisteredSW(_u, r) { if (r) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) r.update().catch(() => {}) }) },
})
