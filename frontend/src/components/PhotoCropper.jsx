import { useEffect, useRef, useState } from 'react';

const VIEW = 280;   // size of the square crop window on screen
const OUT = 400;    // size of the saved picture

// Drag the picture to move it, use the slider to zoom, then save the square that is inside the circle.
export default function PhotoCropper({ file, onDone, onCancel }) {
  const [img, setImg] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });   // where the picture's top-left corner sits inside the window
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const drag = useRef(null);

  useEffect(() => {
    if (!file.type.startsWith('image/')) { setError('Please choose an image file'); return undefined; }
    if (file.size > 10 * 1024 * 1024) { setError('That image is too large (max 10 MB)'); return undefined; }
    let cancelled = false;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const base0 = Math.max(VIEW / image.width, VIEW / image.height);
      setPos({ x: (VIEW - image.width * base0) / 2, y: (VIEW - image.height * base0) / 2 });   // start centred
      setImg(image);
    };
    image.onerror = () => { if (!cancelled) setError('Could not read that image'); };
    image.src = url;
    return () => { cancelled = true; URL.revokeObjectURL(url); };
  }, [file]);

  const base = img ? Math.max(VIEW / img.width, VIEW / img.height) : 1;   // scale at which the picture just covers the window
  const scale = base * zoom;

  // keep the picture covering the whole window
  const clamp = (p, s) => ({
    x: Math.min(0, Math.max(VIEW - img.width * s, p.x)),
    y: Math.min(0, Math.max(VIEW - img.height * s, p.y)),
  });

  function changeZoom(z) {
    const s1 = base * z;
    const cx = (VIEW / 2 - pos.x) / scale;   // the picture point currently in the middle of the window
    const cy = (VIEW / 2 - pos.y) / scale;
    setZoom(z);
    setPos(clamp({ x: VIEW / 2 - cx * s1, y: VIEW / 2 - cy * s1 }, s1));
  }

  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, p: pos }; };
  const move = (e) => {
    if (!drag.current || !img) return;
    setPos(clamp({ x: drag.current.p.x + e.clientX - drag.current.x, y: drag.current.p.y + e.clientY - drag.current.y }, scale));
  };
  const up = () => { drag.current = null; };

  async function save() {
    setBusy(true); setError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = OUT;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, OUT, OUT);
      ctx.drawImage(img, -pos.x / scale, -pos.y / scale, VIEW / scale, VIEW / scale, 0, 0, OUT, OUT);
      let quality = 0.85;
      let data = canvas.toDataURL('image/jpeg', quality);
      while (data.length > 140000 && quality > 0.4) { quality -= 0.1; data = canvas.toDataURL('image/jpeg', quality); }
      await onDone(data);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="cropper">
      <div className="crop-box" style={{ width: VIEW, height: VIEW }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {img && <img src={img.src} alt="" draggable={false}
          style={{ width: img.width * scale, height: img.height * scale, transform: `translate(${pos.x}px, ${pos.y}px)` }} />}
      </div>
      <p className="muted">Drag the picture to move it. Use the slider to zoom.</p>
      <label>Zoom
        <input type="range" min="1" max="3" step="0.01" value={zoom} disabled={!img} onChange={(e) => changeZoom(Number(e.target.value))} />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button onClick={save} disabled={!img || busy}>{busy ? 'Saving...' : 'Use this photo'}</button>
        <button className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
