# Architecture

## Overview
A static, framework-free web app: `index.html` (markup), `style.css`, and `app.js` (about 300 lines of vanilla JavaScript). There is no server; `localStorage` stands in for a database so the full request → accept → seat/time flow can be demonstrated.

## Data model

```
Request {
  id, passengerId, name, route, where, to,
  time,            // preferred pickup time, optional
  status,          // pending | accepted | declined | cancelled | completed
  seat,            // 1-based seat number once accepted
  allottedTime,    // pickup time confirmed by the driver
  vehicle, createdAt
}

Driver {
  vehicle, route, totalSeats, online,
  seats: [requestId | null, ...]   // length = totalSeats
}
```

Seats are stored as an array of request ids rather than a counter. That lets a seat be freed when a passenger cancels or is dropped off, and lets the UI show who sits where.

## State machine

```
pending ──accept──▶ accepted ──drop-off──▶ completed
   │                   │
   ├──decline──▶ declined
   └──cancel───▶ cancelled ◀──cancel / driver offline──┘
```

Accepting finds the first `null` in `seats`, stores the request id there, and writes `seat = index + 1` on the request. Cancelling, completing or going offline sets that slot back to `null`.

## Identity and matching
- Each browser gets a random `passengerId` (UUID), so "my requests" does not rely on name strings.
- A driver sees a pending request only if `normRoute(request.route) === normRoute(driver.route)`. Normalisation lowercases and collapses punctuation and whitespace.

## Rendering
`renderAll()` reads storage and rebuilds the passenger list, driver seat grid, booked list and pending list. It is called after every action and tab switch. All user text passes through `esc()` to prevent HTML injection. Buttons use `data-action` attributes with a single delegated click handler instead of inline `onclick`.

## Cross-tab sync
The browser's `storage` event fires in other tabs when `localStorage` changes, so two tabs behave like two devices in the same browser.

## Why this is a prototype
| Limitation | Consequence |
|---|---|
| `localStorage` is per browser | Two phones never share data |
| Read-modify-write without locking | With a shared DB, two drivers could take the same request or the last seat |
| No authentication | Anyone can act as driver or passenger |
| Text-based routes | No proximity or direction awareness |

## Production design
- **Backend:** Supabase or Firebase, or Node with Postgres and WebSockets.
- **Tables:** `users`, `drivers`, `vehicles`, `routes` (ordered coordinates), `requests`, `seat_assignments`.
- **Atomic accept:** one transaction or RPC that locks the vehicle row, checks a free seat, assigns it and updates the request status.
- **Realtime:** subscribe drivers to requests on their route and passengers to their own requests.
- **Matching:** phone GPS plus route geometry. Notify a driver only when the passenger is ahead of the vehicle on the same route and within a set distance, and estimate arrival from vehicle speed.
- **Trust and safety:** verified accounts, SOS, trip sharing, ratings.
