import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Profile picture, or a coloured circle with the first letter when there is no picture.
// zoom = clicking the picture opens it large in an overlay with a close button (profile card only, not in lists).
export default function Avatar({ user, size = '', zoom = false }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const cls = ('avatar ' + size).trim();
  const name = user.full_name || user.name || user.email || '?';
  if (!user.photo) return <span className={cls} data-role={user.role}>{name[0]}</span>;
  if (!zoom) return <img className={cls} src={user.photo} alt="" />;

  return (
    <>
      <img className={cls + ' zoomable'} src={user.photo} alt={'Photo of ' + name} role="button" tabIndex={0} title="View photo"
        onClick={() => setOpen(true)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true); } }} />
      {open && createPortal(
        <div className="overlay lightbox" role="dialog" aria-modal="true" aria-label={'Photo of ' + name} onClick={() => setOpen(false)}>
          <button className="icon zoom-close" aria-label="Close photo" onClick={() => setOpen(false)}>&times;</button>
          <figure>
            <img src={user.photo} alt={'Photo of ' + name} />
            <figcaption>{name}</figcaption>
          </figure>
        </div>,
        document.body,
      )}
    </>
  );
}
