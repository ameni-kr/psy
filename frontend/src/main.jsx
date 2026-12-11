import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import './styles/tokens.css'
import './styles/base.css'
import './styles/ui.css'
import './styles/app.css'
import App from './App.jsx'
import { ToastProvider } from './components/ui/ToastProvider'
import { ConfirmProvider } from './components/ui/ConfirmProvider'
import { AuthProvider } from './features/auth/AuthProvider'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <ConfirmProvider>
          <AuthProvider>
            <div className="backdrop" aria-hidden />
            <App />
          </AuthProvider>
        </ConfirmProvider>
      </ToastProvider>
    </MotionConfig>
  </StrictMode>,
)
