import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useState } from 'react'
import './PreferenceDiscoveryToast.css'

export type PreferenceNotice = { text: string }

export default function PreferenceDiscoveryToast({ notice }: { notice: PreferenceNotice | null }) {
  const [visible, setVisible] = useState(false)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (!notice) return
    setVisible(true)
    void new Audio(`${import.meta.env.BASE_URL}assets/sound/find.mp3`).play().catch(() => {})
    const timer = window.setTimeout(() => setVisible(false), 4_000)
    return () => window.clearTimeout(timer)
  }, [notice])

  return <AnimatePresence>
    {visible && notice && <motion.div role="status" className="preference-discovery-toast"
      initial={{ opacity: 0, y: reducedMotion ? 0 : 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reducedMotion ? 0 : 24 }}
      transition={{ duration: reducedMotion ? 0 : .3 }}>
      {notice.text}
    </motion.div>}
  </AnimatePresence>
}
