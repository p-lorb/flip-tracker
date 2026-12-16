import { useEffect } from 'react'

// The photo, big. Tap anywhere or press Escape to close (without closing the form underneath).
export default function PhotoLightbox({ src, alt, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <img src={src} alt={alt} />
      <button type="button" className="btn secondary small lightbox-close" onClick={onClose}>Close</button>
    </div>
  )
}
