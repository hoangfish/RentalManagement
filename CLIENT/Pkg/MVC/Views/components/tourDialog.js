import { escapeHtml } from './dom.js';
import { icons } from './icons.js';
import { assetUrl } from '../../../Common/constant.js';
import { mountPanoViewer } from './panoViewer.js';
import { linksOf, stepTo } from './tourWalk.js';

// Full-screen 3D (360°) viewer for a room.
//   openTourDialog({ title, panoramas: [{ url, label }], onClose })
// `url` may be a server path (/uploads/...), a full http(s) URL or a blob: URL (landlord's preview before posting).
// With several panoramas a row of spot buttons appears (used once rooms have more than one 360° photo).
// Returns { close }.
// onLinksChange(spotIndex, links): pass it (landlord preview) to allow placing arrows.
export function openTourDialog({ title, panoramas, onClose, onLinksChange }) {
  const previouslyFocused = document.activeElement;
  const spots = panoramas.map((p, i) => ({
    url: /^(blob:|data:)/.test(p.url) ? p.url : assetUrl(p.url),
    label: p.label || `Spot ${i + 1}`,
    links: p.links || [],
  }));
  let index = 0;

  const backdrop = document.createElement('div');
  backdrop.className = 'tour-backdrop';
  backdrop.innerHTML = `
    <div class="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <header class="tour-head">
        <div class="tour-titles">
          <h2 id="tour-title">${escapeHtml(title || 'Room')}</h2>
          <p class="tour-spot" id="tour-spot"></p>
        </div>
        <button type="button" class="icon-btn tour-close" aria-label="Close 3D view">${icons.close(22)}</button>
      </header>
      ${spots.length > 1 ? `<nav class="tour-spots" aria-label="Spots in this room">${spots.map((s, i) =>
        `<button type="button" class="chip${i === 0 ? ' on' : ''}" data-i="${i}">${escapeHtml(s.label)}</button>`).join('')}</nav>` : ''}
      ${onLinksChange && spots.length > 1 ? '<div class="tour-edit"></div>' : ''}
      <div class="tour-stage"></div>
    </div>`;
  document.body.appendChild(backdrop);
  document.body.classList.add('no-scroll');

  const $ = (s) => backdrop.querySelector(s);
  let placing = null; // the spot an arrow is being placed towards
  const editBar = $('.tour-edit');
  const paintSpot = () => {
    $('#tour-spot').textContent = spots.length > 1 ? spots[index].label : '';
    backdrop.querySelectorAll('.tour-spots .chip').forEach((c) => c.classList.toggle('on', Number(c.dataset.i) === index));
    if (!editBar) return;
    editBar.innerHTML = `<span>${placing === null ? 'Place an arrow to:' : `Now click in the picture where the way to ${escapeHtml(spots[placing].label)} is`}</span>
      ${spots.map((s, i) => (i === index ? '' : `<button type="button" class="chip${i === placing ? ' on' : ''}" data-to="${i}">${escapeHtml(s.label)}</button>`)).join('')}
      <button type="button" class="btn btn-ghost btn-sm" data-clear>Reset arrows here</button>`;
  };
  const save = () => {
    onLinksChange(index, spots[index].links);
    viewer.setLinks(linksOf(spots, index));
    placing = null;
    paintSpot();
  };
  let busy = false;
  const viewer = mountPanoViewer($('.tour-stage'), {
    url: spots[0].url,
    label: spots[0].label,
    links: linksOf(spots, 0),
    onNavigate: async (link) => {
      if (busy) return;
      busy = true;
      placing = null;
      if (await viewer.walk(stepTo(spots, index, link))) { index = link.to; paintSpot(); }
      busy = false;
    },
    onPick: (yaw, pitch) => {
      if (placing === null || busy) return false;
      spots[index].links = [...spots[index].links.filter((l) => l.to !== placing), { to: placing, yaw, pitch }];
      save();
      return true;
    },
  });
  paintSpot();
  editBar?.addEventListener('click', (e) => {
    if (busy) return;
    if (e.target.closest('[data-clear]')) { spots[index].links = []; save(); return; }
    const chip = e.target.closest('[data-to]');
    if (chip) { placing = Number(chip.dataset.to); paintSpot(); }
  });

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    viewer.destroy();
    backdrop.remove();
    // keep the page locked when the room details are still open underneath
    if (!document.querySelector('.dialog-backdrop')) document.body.classList.remove('no-scroll');
    previouslyFocused?.focus?.();
    onClose?.();
  };
  // Capture phase on window: Escape closes only this viewer, not the room details underneath it.
  const onKey = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (document.fullscreenElement) return; // the browser leaves full screen first
    close();
  };
  window.addEventListener('keydown', onKey, true);

  $('.tour-close').addEventListener('click', close);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelector('.tour-spots')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-i]');
    if (!btn || busy) return;
    index = Number(btn.dataset.i);
    placing = null;
    viewer.setUrl(spots[index].url, linksOf(spots, index));
    paintSpot();
  });

  $('.tour-stage .pano-canvas')?.focus({ preventScroll: true });
  return { close };
}
