import { createRoot } from 'react-dom/client'
import '@fontsource/fredoka/400.css'
import '@fontsource/fredoka/500.css'
import '@fontsource/fredoka/600.css'
import '@fontsource/fredoka/700.css'
import './styles.css'
import App from './App'
import WidgetApp from './Widget'

const isWidget = location.hash === '#widget'
createRoot(document.getElementById('root')!).render(isWidget ? <WidgetApp /> : <App />)
