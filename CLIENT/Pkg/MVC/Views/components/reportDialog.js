import { URL_SERVER_BACKEND } from '../../../Common/constant.js';
import { HttpClientImpl } from '../../../Protocols/Http/httpclientimpl.js';
import { toast } from './toast.js';

export function openReport(type, targetId) {
  const box = document.createElement('div');
  box.className = 'tour-backdrop';
  box.innerHTML = `
    <form class="card account-card" role="dialog" aria-modal="true" aria-label="Report">
      <h3>${type === 'chat' ? 'Report this user' : 'Report this listing'}</h3>
      <label>Reason<select name="reason" class="pano-label">
        <option>Scam</option><option>Wrong information</option><option>Inappropriate content</option><option>Other</option></select></label>
      <label>Details (optional)<textarea name="description" class="pano-label" rows="3" maxlength="1000"></textarea></label>
      <div class="pano-actions"><button class="btn btn-primary">Send report</button>
        <button type="button" class="btn btn-ghost" data-close>Cancel</button></div>
    </form>`;
  document.body.appendChild(box);
  box.querySelector('[data-close]').onclick = () => box.remove();
  box.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const { reason, description } = e.target.elements;
    const res = await HttpClientImpl.getInstance().sendPostRequest(`${URL_SERVER_BACKEND}/api/v1/reports`,
      { type, targetId, reason: reason.value, description: description.value });
    toast(res.message);
    if (res.success) box.remove();
  };
}
