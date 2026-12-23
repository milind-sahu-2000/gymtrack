import { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Centered dialog. Closes on Escape, on the X, or when you click the dimmed background.
// Rendered into <body> so cards with hover effects can never shift it.
export default function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="overlay" onMouseDown={onClose}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}>&times;</button>
        </header>
        {children}
      </div>
    </div>,
    document.body,
  );
}
