import { escapeHtml } from './dom.js';
import { formatMoney, formatDistance } from './format.js';
import { assetUrl, NEARBY_LABEL } from '../../../Common/constant.js';
import { icons } from './icons.js';
import { openTourDialog } from './tourDialog.js';

// Room details: photo gallery, facts, the 360° "View 3D" button and "show contact details".
// Returns { close } so the caller can close it when leaving the page.

      </div>
    </div>`;
  document.body.appendChild(backdrop);
  document.body.classList.add('no-scroll');

  const $ = (s) => backdrop.querySelector(s);
  const offs = [];
  const close = () => {
    tour?.close(); // (this also sets tour back to null)
    offs.forEach((off) => off());
    document.removeEventListener('keydown', onKey);
    document.body.classList.remove('no-scroll');
    backdrop.remove();
    previouslyFocused?.focus?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  $('.dialog-close').addEventListener('click', close);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop) close(); });
  backdrop.querySelector('.dialog-thumbs').addEventListener('click', (e) => {
    const btn = e.target.closest('.thumb-btn');
    if (!btn) return;
    const i = Number(btn.dataset.i);
    $('#dlg-main').src = photos[i];
    $('#dlg-main').alt = `Photo ${i + 1} of ${photos.length}`;
    backdrop.querySelectorAll('.thumb-btn').forEach((b) => b.classList.toggle('on', b === btn));
  });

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
