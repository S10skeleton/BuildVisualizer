import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

const root = createRoot(document.getElementById('root'))
const share = /^\/q\/([A-Za-z0-9_-]{20,64})\/?$/.exec(window.location.pathname)

if (share) {
  // Customer quote page: no login, no shop app, its own light styling.
  import('./share/SharePage').then(({ default: SharePage }) => {
    root.render(<StrictMode><SharePage token={share[1]} /></StrictMode>)
  })
} else {
  Promise.all([import('./App'), import('./index.css')]).then(([{ default: App }]) => {
    root.render(<StrictMode><App /></StrictMode>)
  })
}
