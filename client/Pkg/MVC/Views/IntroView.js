import { BaseView } from './BaseView.js';
import { ROUTES, ROLES, APP_NAME } from '../../Common/constant.js';
import { icons } from './components/icons.js';

const feature = (icon, title, text) => `
  <article class="feature">
    <span class="feature-icon">${icon}</span>
    <h3>${title}</h3>
    <p>${text}</p>
  </article>`;

const steps = (items) => `<ol class="steps">${items.map((s) => `<li>${s}</li>`).join('')}</ol>`;

// Isometric room used in the hero preview
cpreview from photos</li>
              <li>${icons.chat(16)} Talk to owners directly</li>
            </ul>
          </div>

          <div class="hero-visual" aria-hidden="true">
            <div class="preview">
              <div class="preview-bar">${APP_NAME} – Find a room</div>
              <div class="preview-body">
                <div class="preview-card">
                  <div class="thumb">Room photo</div>
                  <div class="info">
                    <strong>Studio near Ben Thanh Market</strong>
                    <span class="muted">Studio • Long-term rental</span>
                    <span>District 1 • 0.8 km away • 28 m²</span>
                    <b class="price">4,500,000 đ/month</b>
                  </div>
                  <span class="chip">View 3D</span>
                </div>
                <div class="preview-card faded">
                  <div class="thumb">Room photo</div>
                  <div class="info">
                    <strong>Balcony room, District 4</strong>
                    <span class="muted">1 bedroom • Mezzanine</span>
                    <span>District 4 • 1.2 km away • 22 m²</span>
                    <b class="price">3,800,000 đ/month</b>
                  </div>
                  <span class="chip">View 3D</span>
                </div>
              </div>
            </div>
            <div class="float-3d">
              ${roomSvg}
              <span class="badge-3d">3D</span>
            </div>
          </div>
        </section>

        <section id="features" class="section">
          <div class="section-head">
            <h2>Everything you need to choose with confidence</h2>
            <p class="muted">One place for tenants to search and landlords to list.</p>
          </div>
          <div class="features">
            ${feature(icons.pin(24), 'Search around you', 'Enter an address or area, set a radius, your budget and the minimum size. See matching rooms on a list and on the map.')}
            ${feature(icons.cube(24), '3D room preview', 'Photos uploaded by the landlord are stitched together by AI into a 3D model, so you can look around before you go.')}
            ${feature(icons.home(24), 'Post a room in minutes', 'Landlords add their name, the room’s address, size, price and photos. That is all it takes to appear in search.')}
            ${feature(icons.chat(24), 'Talk directly', 'Happy with a room? Contact the owner and negotiate the details yourselves — no middleman.')}
          </div>
        </section>

        <section id="how" class="section alt">
          <div class="section-head">
            <h2>How it works</h2>
          </div>
          <div class="how">
            <div class="how-col">
              <h3>For tenants</h3>
              ${steps([
                'Create an account and choose <b>Rent a room</b>.',
                'Enter an address, radius and budget to see nearby rooms.',
                'Open the 3D preview, then message the owner.',
              ])}
            </div>
            <div class="how-col" id="landlords">
              <h3>For landlords</h3>
              ${steps([
                'Create an account and choose <b>Rent out a room</b>.',
                'Add your name, the room’s details and its address.',
                'Upload photos — we build the 3D model for you.',
              ])}
            </div>
          </div>
        </section>

        <section class="cta">
          <h2>Ready to find — or fill — a room?</h2>
          <div class="hero-cta center">
            <a class="btn btn-light btn-lg" href="#${ROUTES.REGISTER}?role=${ROLES.TENANT}">I’m looking for a room</a>
            <a class="btn btn-outline-light btn-lg" href="#${ROUTES.REGISTER}?role=${ROLES.LANDLORD}">I have a room to rent out</a>
          </div>
        </section>
      </main>

      <footer class="footer">
        <span>© ${APP_NAME}</span>
        <span class="footer-links">
          <a href="#${ROUTES.LOGIN}">Log in</a>
          <a href="#${ROUTES.REGISTER}">Sign up</a>
        </span>
      </footer>`;
  }

  onMount() {
    // Hash is used for routing, so section links scroll with JS instead of #anchors.
    this.$$('[data-scroll]').forEach((btn) =>
      btn.addEventListener('click', () =>
        this.$(`#${btn.dataset.scroll}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })));
  }
}
