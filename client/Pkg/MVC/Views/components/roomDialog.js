import { escapeHtml } from './dom.js';
import { formatMoney, formatDistance } from './format.js';
import { assetUrl, NEARBY_LABEL } from '../../../Common/constant.js';
import { icons } from './icons.js';
import { openTourDialog } from './tourDialog.js';

// Room details: photo gallery, facts, the 360° "View 3D" button and "show contact details".
// Returns { close } so the caller can close it when leaving the page.
export function openRoomDialog({ room, controller, center }) {
  const panoramas = room.panoramas || [];
  const has3d = panoramas.length > 0;
  const previouslyFocused = document.activeElement;
  const backdrop = document.createElement('div');
  backdrop.className = 'dialog-backdrop';

  const photos = room.photos.map((p) => assetUrl(p.url));
  const facts = [
    room.distanceKm != null && center ? `${center.approximate ? '~' : ''}${formatDistance(room.distanceKm)} from your address` : '',
    room.area ? `${room.area} m²` : '',
    room.maxPeople ? `up to ${room.maxPeople} ${room.maxPeople === 1 ? 'person' : 'people'}` : '',
  ].filter(Boolean).join(' • ');
  const tags = [...room.amenities, ...room.nearby.map((n) => NEARBY_LABEL[n]).filter(Boolean)];

  // Opening the 3D view is what counts as a "3D view" on the landlord's dashboard.
  let tour = null;
  const open3d = () => {
    if (tour) return;
    controller.recordView3d(room.id);
    tour = openTourDialog({ title: room.title, panoramas, onClose: () => { tour = null; } });
  };
  $('#view3d-btn')?.addEventListener('click', open3d);
  $('#view3d-btn2')?.addEventListener('click', open3d);

  const box = $('#contact');
  const contactBtn = $('#contact-btn');
  contactBtn.addEventListener('click', () => {
    contactBtn.disabled = true;
    contactBtn.textContent = 'Loading…';
    controller.loadContact(room.id);
  });
  offs.push(controller.on('contactLoaded', (id, c) => {
    if (id !== room.id) return;
    const tel = String(c.phone).replace(/[^\d+]/g, '');
    box.innerHTML = `
      <p><strong>${escapeHtml(c.ownerName)}</strong></p>
      <p>Phone: <a href="tel:${escapeHtml(tel)}">${escapeHtml(c.phone)}</a></p>
      <p>Email: <a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></p>
      <p class="muted small">Contact the owner to arrange a viewing and agree on the price.</p>`;
  }));
  offs.push(controller.on('contactFailed', (id, message) => {
    if (id !== room.id) return;
    contactBtn.disabled = false;
    contactBtn.textContent = 'Show contact details';
    box.insertAdjacentHTML('beforeend', `<p class="field-error" role="alert">${escapeHtml(message)}</p>`);
  }));

  $('.dialog-close').focus();
  return { close };
}
