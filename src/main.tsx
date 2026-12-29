import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

const CrystalComparison = import.meta.env.DEV ? React.lazy(() => import('./components/CrystalComparison')) : null
const showCrystalComparison = CrystalComparison && new URLSearchParams(window.location.search).has('crystal-preview')
const container = document.getElementById('root')!
createRoot(container).render(
  <React.StrictMode>
    {showCrystalComparison ? <React.Suspense fallback={null}><CrystalComparison /></React.Suspense> : <App />}
  </React.StrictMode>
)
