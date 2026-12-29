# Roommate Finder

Find a room / list a room, with a 360° 3D preview (one 360° photo per room for now; linking several spots comes next).

```
RoommateFinder/
├── CLIENT/            Web client (HTML + JS, no build step) – same MVC layout as the hotel project
│   ├── index.html
│   ├── serve.js       tiny static server (npm start)
│   └── Pkg/
│       ├── Common/        constant.js, validators.js, signal.js
│       ├── MVC/
│       │   ├── Models/        UserModel.js, RoomModel.js, SearchModel.js
│       │   ├── Controller/    UserController.js, RoomController.js, SearchController.js
│       │   └── Views/         main.js, Router.js, *View.js, components/, styles/
│       ├── Protocols/
│       │   ├── Http/          httpclient.js (interface) + httpclientimpl.js
│       │   └── SocketIO/      socketclient.js, NotiCtrl.js
│       ├── Utils/         Logger/, Storage/
│       └── Vendor/        leaflet/ (map library, BSD-2), three/ (3D library, MIT – loaded only when a 3D view is opened)
├── HTTP_SERVER/       REST API: Express + Firebase Firestore
│   ├── app.js
│   └── Apps/{config,controllers,middlewares,models,routes,common}
└── SOCKET_SERVER/     Socket.IO server (JWT-authenticated)
```

## One-time Firebase setup
1. https://console.firebase.google.com → create a project.
2. **Build → Firestore Database → Create database** (production mode is fine – only the server touches it).
3. **Project settings → Service accounts → Generate new private key.**
   Save the file as `HTTP_SERVER/serviceAccountKey.json`. It is git-ignored – never commit or share it.

## Run it
```bash
# 1) API
cd HTTP_SERVER
cp .env.example .env          # then fill in JWT_SECRET and NOMINATIM_CONTACT (see the comments inside)
npm install
npm start                     # http://localhost:3000

# 2) Realtime (optional for now – the app works without it)
cd ../SOCKET_SERVER
cp .env.example .env          # same JWT_SECRET as HTTP_SERVER
npm install
npm start                     # http://localhost:3001

# 3) Client
cd ../CLIENT
npm start                     # http://localhost:5173
```
Server URLs live in `CLIENT/Pkg/Common/constant.js`.

## API (so far)
| Method | URL | Body | Notes |
|---|---|---|---|
| POST | `/api/v1/users/register` | firstName, lastName, phone, email, password, role | role: `tenant` or `landlord`. Returns `{ user, token }` |
| POST | `/api/v1/users/login` | emailOrPhone, password, role | Returns `{ user, token }` |
| POST | `/api/v1/users/logout` | – | Client discards the token |
| GET  | `/api/v1/users/me` | – | Needs `Authorization: Bearer <token>` |

| GET  | `/api/v1/rooms/mine` | – | Landlord: own rooms (all statuses) |
| POST | `/api/v1/rooms` | multipart: ownerName, title, address, area, price, maxPeople, description, amenities (JSON), photoOrder (JSON), `photos` files, `panoramaPlan` (JSON) + `panoramas` file, intent (`draft`/`publish`) | Landlord. Publishing needs every field and at least 1 photo. The 360° photo is optional |
| GET  | `/api/v1/rooms/:id` | – | Landlord: own room (edit form) |
| PATCH | `/api/v1/rooms/:id` | same as POST, intent `draft`/`publish`/`save` | `photoOrder` = final photo order: existing photo ids and `"new"` placeholders; ids left out are deleted. `panoramaPlan` = final list of 360° photos, e.g. `[{"id":"<existing id>"\|"new","label":"Living room"}]` (the n-th `"new"` is the n-th `panoramas` file). Left out = keep as is; `[]` = remove all |
| PATCH | `/api/v1/rooms/:id/status` | `{ "status": "active" \| "hidden" \| "rented" }` | Show / hide / mark rented |
| GET  | `/api/v1/rooms/search` | query: `address`, `radiusKm`, `minPrice`, `maxPrice`, `minArea`, `nearby` (`school,market,bus`) | Tenant. Visible rooms near the address, nearest first, with `distanceKm`. No address = latest rooms |
| POST | `/api/v1/rooms/:id/view3d` | – | Tenant. Counts a "View 3D" open (landlord's dashboard stat) |
| GET  | `/api/v1/rooms/:id/contact` | – | Tenant. Owner name, phone and email (only on request) |
| GET  | `/uploads/rooms/<roomId>/<file>` | – | Room photos (static files) |

## Client routes
| Hash | Who | Screen |
|---|---|---|
| `#/` | everyone | Intro |
| `#/login`, `#/register` | signed-out | Login / register |
| `#/rooms` | landlord | My rooms (dashboard) |
| `#/rooms/new`, `#/rooms/edit?id=…` | landlord | Post / edit a room |
| `#/home` | tenant | Find a room: search form, results, map, room details |

### 360° photos (3D view)
- The landlord adds **one 360° photo** per room (a flat *equirectangular* picture, exactly 2:1, from 2048×1024 up to 8192×4096 px, JPG/PNG/WebP, ≤ 25 MB).
  The browser checks the shape first (and shrinks over-size files), the server checks it again from the file header (`common/images.js`).
- Stored next to the room photos as `uploads/rooms/<roomId>/pano-<random>.jpg`; saved on the room as `panoramas[{id,file,label}]`.
  The API sends them as `panoramas[{id,label,url}]` (search results, landlord list, edit form).
- Tenants: **View 3D** on a result opens the room details, then **View in 3D (360°)** opens the viewer
  (`Views/components/panoViewer.js` = Three.js sphere, `tourDialog.js` = full-screen window). Drag / swipe to look around,
  wheel or pinch to zoom, arrow keys, auto-rotate, full screen. Opening it is what counts as a "3D view" on the landlord's dashboard.
- Landlords can press **Preview in 3D** on the post / edit form before posting.
- Limits are `MAX_PANORAMAS` etc. in both `constant.js` files. Raise `MAX_PANORAMAS` and the viewer already shows a row of spot buttons.

Room photos are shrunk in the browser (max 2560 px) before upload. They are stored in
`HTTP_SERVER/uploads/` (git-ignored) so the future 3D service can read them straight from disk.
The map is Leaflet (bundled in `CLIENT/Pkg/Vendor/leaflet`) with OpenStreetMap tiles. "Near school / market / bus station"
comes from OpenStreetMap's Overpass API: after a room is posted, the server looks up what is within ~700 m and stores it on the room.
If address lookup or the map does not work, run `npm run check:net` in `HTTP_SERVER/`: it tests every outside service
(Nominatim, Photon, Overpass, map tiles) from that machine and shows which one is blocked. Address lookups fall back from
Nominatim to Photon, are biased towards Ho Chi Minh City (`GEOCODE_BIAS`, `GEOCODE_VIEWBOX` in `.env`), and the map switches
through a list of free tile servers by itself (`MAP_TILE_SOURCES` in `CLIENT/Pkg/Common/constant.js`). Rooms posted while the service was
down get their location automatically on a later search.
Addresses are turned into map coordinates with OpenStreetMap Nominatim (free, no key, 1 request/second);
if an address cannot be found the room is still posted, but without a map position.

## Firestore data
- `users/{id}` – profile, `passwordHash` (bcrypt), `role`, `createdAt`
- `userIndex/email_…` and `userIndex/phone_…` – make email/phone unique (written in the same transaction as the user)
- `rooms/{id}` – `ownerId`, `ownerName`, `title`, `address`, `location {lat,lng,approximate}`, `area`, `price`, `maxPeople`, `description`, `amenities[]`, `nearby[]`, `photos[{id,file}]`, `panoramas[{id,file,label}]`, `status` (`draft`/`active`/`hidden`/`rented`), `views3d`, `createdAt`, `updatedAt`
