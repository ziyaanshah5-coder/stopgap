# Stopgap 🚏

**Catch a ride mid-route.** Stopgap connects school and college students with drivers (bus, auto, traveller van) who have empty seats, so students who aren't near an official stop don't have to wait for a vehicle that may pass them by.

A passenger requests a pickup from wherever they're standing on a route. A driver on that route sees the request, checks seat availability, and accepts it by assigning a **seat** and a **pickup time**. Both sides are independent and see each other's updates.

> **Status:** working front-end prototype. Data is stored in the browser (`localStorage`), so there is no server yet. See [Roadmap](#roadmap).

## Features

**Passenger**
- Send a pickup request with route, exact standing spot, destination and optional time
- Live status: waiting, accepted (seat number and pickup time), declined, cancelled, completed
- Cancel a request; a cancelled accepted seat is freed for others

**Driver**
- Go online with vehicle type, route and total seats
- See only pending requests that match the driver's route
- Accept with a confirmed pickup time; the next free seat is assigned automatically
- Seat grid showing who is where, "Mark dropped off" to free a seat, accepting disabled when full

## Try it

No build step or dependencies.

```bash
git clone https://github.com/<your-username>/stopgap.git
cd stopgap
# just open index.html, or serve it:
python3 -m http.server 8000   # then visit http://localhost:8000
```

**Two-device demo:** open `index.html` in one tab as the passenger and `index.html#driver` in a second tab as the driver. Use the *same route text* on both (matching ignores case and punctuation). Tabs sync through the browser's `storage` event.

## Deploy free on GitHub Pages

1. Push the repo to GitHub.
2. **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root.**
3. Your app goes live at `https://<your-username>.github.io/stopgap/`.

## Project structure

```
stopgap/
├── index.html            # markup for both passenger and driver views
├── style.css             # styling, light/dark mode
├── app.js                # state, actions, rendering
├── docs/ARCHITECTURE.md  # engineering notes
├── LICENSE
└── README.md
```

## How it works (short version)

Two keys in `localStorage` act as the database:

| Key | Holds |
|---|---|
| `stopgap_requests` | array of requests: `id, passengerId, name, route, where, to, time, status, seat, allottedTime, vehicle` |
| `stopgap_driver` | `vehicle, route, totalSeats, seats[], online`, where `seats[i]` is a request id or `null` |

A request moves through: `pending → accepted → completed`, or `pending/accepted → cancelled`, or `pending → declined`.

Every action writes to storage and calls `renderAll()`, which rebuilds the UI from storage. More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Known limitations

- No real backend, so devices don't sync (tabs in one browser do).
- One driver per browser; in a real system many drivers share one route.
- Locations are free text, not GPS. Route matching is by normalised text.
- No accounts, verification or payments.

## Roadmap

- [ ] Backend (Supabase or Firebase) with realtime updates and many drivers
- [ ] Atomic seat assignment so two drivers can't accept the same request
- [ ] Phone-number login; college ID check for students, licence check for drivers
- [ ] GPS and live map; only notify drivers whose vehicle is behind the passenger on the route
- [ ] Safety: SOS button, trip sharing with a parent or guardian
- [ ] Fares and payments (flat fare or per-km)
- [ ] Ratings, notifications (push/SMS), multi-language UI

## License

MIT, see [LICENSE](LICENSE).
