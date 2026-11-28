/* Stopgap — prototype logic.
 * Storage: localStorage acts as a stand-in backend (see docs/ARCHITECTURE.md).
 * Open the page in two tabs (index.html and index.html#driver) to simulate two devices.
 */
(() => {
  'use strict';

  const KEYS = {
    requests: 'stopgap_requests',
    driver: 'stopgap_driver',
    pid: 'stopgap_passenger_id',
    name: 'stopgap_passenger_name'
  };

  const STATUS_LABEL = {
    pending: 'Waiting for a driver',
    declined: 'Declined',
    cancelled: 'Cancelled',
    completed: 'Completed'
  };

  const $ = (id) => document.getElementById(id);

  /* ---------- storage helpers ---------- */
  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage blocked/full */ }
  }
  function remove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  const uid = () =>
    (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  function passengerId() {
    let id = read(KEYS.pid, null);
    if (!id) { id = uid(); write(KEYS.pid, id); }
    return id;
  }

  const normRoute = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const nowHHMM = () => new Date().toTimeString().slice(0, 5);

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------- tabs ---------- */
  function showTab(role) {
    const driver = role === 'driver';
    $('tabDriver').classList.toggle('active', driver);
    $('tabPassenger').classList.toggle('active', !driver);
    $('tabDriver').setAttribute('aria-selected', String(driver));
    $('tabPassenger').setAttribute('aria-selected', String(!driver));
    $('viewDriver').hidden = !driver;
    $('viewPassenger').hidden = driver;
    renderAll();
  }
  $('tabPassenger').addEventListener('click', () => showTab('passenger'));
  $('tabDriver').addEventListener('click', () => showTab('driver'));

  /* ---------- passenger: send request ---------- */
  $('requestForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('pName').value.trim();
    const route = $('pRoute').value.trim();
    const where = $('pWhere').value.trim();
    const to = $('pTo').value.trim();
    if (!name || !route || !where || !to) { toast('Please fill in all required fields.'); return; }

    write(KEYS.name, name);
    const list = read(KEYS.requests, []);
    list.unshift({
      id: uid(), passengerId: passengerId(), name, route, where, to,
      time: $('pTime').value || '',
      status: 'pending', seat: null, allottedTime: null, vehicle: null,
      createdAt: Date.now()
    });
    write(KEYS.requests, list);
    $('pWhere').value = ''; $('pTo').value = '';
    toast('Request sent. Waiting for a driver on your route.');
    renderAll();
  });

  /* ---------- driver: go online ---------- */
  $('driverSetup').addEventListener('submit', (e) => {
    e.preventDefault();
    const route = $('dRoute').value.trim();
    const total = Math.max(1, Math.min(40, parseInt($('dSeats').value, 10) || 1));
    if (!route) { toast('Enter the route you are driving.'); return; }
    write(KEYS.driver, {
      vehicle: $('dVehicle').value, route, totalSeats: total,
      seats: new Array(total).fill(null), online: true
    });
    renderAll();
  });

  /* ---------- actions (event delegation) ---------- */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;
    if (action === 'accept') acceptRequest(id);
    else if (action === 'decline') setStatus(id, 'declined');
    else if (action === 'cancel') cancelRequest(id);
    else if (action === 'complete') completeRequest(id);
    else if (action === 'offline') goOffline();
    else if (action === 'reset') resetDemo();
  });

  function findReq(list, id) { return list.find((r) => r.id === id); }

  function freeSeat(drv, reqId) {
    if (drv) drv.seats = drv.seats.map((s) => (s === reqId ? null : s));
  }

  function acceptRequest(id) {
    const drv = read(KEYS.driver, null);
    const list = read(KEYS.requests, []);
    const req = findReq(list, id);
    if (!drv || !req || req.status !== 'pending') { renderAll(); return; }

    const input = document.querySelector('[data-time-for="' + CSS.escape(id) + '"]');
    const time = input ? input.value : '';
    if (!time) { toast('Set a pickup time first.'); return; }

    const idx = drv.seats.indexOf(null);
    if (idx === -1) { toast('No free seats left.'); return; }

    drv.seats[idx] = id;
    req.status = 'accepted';
    req.seat = idx + 1;
    req.allottedTime = time;
    req.vehicle = drv.vehicle;
    write(KEYS.driver, drv);
    write(KEYS.requests, list);
    toast('Accepted — ' + req.name + ' gets seat ' + req.seat + '.');
    renderAll();
  }

  function setStatus(id, status) {
    const list = read(KEYS.requests, []);
    const req = findReq(list, id);
    if (!req) return;
    req.status = status;
    write(KEYS.requests, list);
    renderAll();
  }

  function cancelRequest(id) {
    const list = read(KEYS.requests, []);
    const req = findReq(list, id);
    if (!req || (req.status !== 'pending' && req.status !== 'accepted')) return;
    const drv = read(KEYS.driver, null);
    if (req.status === 'accepted' && drv) { freeSeat(drv, id); write(KEYS.driver, drv); }
    req.status = 'cancelled';
    write(KEYS.requests, list);
    toast('Request cancelled.');
    renderAll();
  }

  function completeRequest(id) {
    const list = read(KEYS.requests, []);
    const req = findReq(list, id);
    if (!req || req.status !== 'accepted') return;
    const drv = read(KEYS.driver, null);
    if (drv) { freeSeat(drv, id); write(KEYS.driver, drv); }
    req.status = 'completed';
    write(KEYS.requests, list);
    toast('Drop-off recorded. Seat is free again.');
    renderAll();
  }

  function goOffline() {
    const list = read(KEYS.requests, []);
    list.forEach((r) => { if (r.status === 'accepted') r.status = 'cancelled'; });
    write(KEYS.requests, list);
    remove(KEYS.driver);
    renderAll();
  }

  function resetDemo() {
    if (!confirm('Clear all requests and driver data stored in this browser?')) return;
    remove(KEYS.requests); remove(KEYS.driver);
    renderAll();
    toast('Demo data cleared.');
  }

  /* ---------- rendering ---------- */
  const empty = (msg) => '<p class="empty">' + esc(msg) + '</p>';

  function passengerTicket(r) {
    const label = r.status === 'accepted'
      ? 'Seat ' + r.seat + ' · pickup ' + r.allottedTime
      : STATUS_LABEL[r.status];
    const cancelBtn = (r.status === 'pending' || r.status === 'accepted')
      ? '<div class="ticket-actions"><button class="btn small danger" data-action="cancel" data-id="' + esc(r.id) + '">Cancel request</button></div>'
      : '';
    return '<div class="ticket">'
      + '<div class="ticket-top"><strong>' + esc(r.where) + ' → ' + esc(r.to) + '</strong>'
      + '<span class="status ' + r.status + '">' + esc(label) + '</span></div>'
      + '<div class="ticket-meta">' + esc(r.route) + (r.vehicle ? ' · ' + esc(r.vehicle) : '') + '</div>'
      + cancelBtn + '</div>';
  }

  function driverPendingTicket(r, full) {
    return '<div class="ticket">'
      + '<div class="ticket-top"><strong>' + esc(r.name) + '</strong>'
      + '<span class="status pending">' + (r.time ? 'Wants ' + esc(r.time) : 'Any time') + '</span></div>'
      + '<div class="ticket-meta">Pickup near ' + esc(r.where) + ' · headed to ' + esc(r.to) + '</div>'
      + '<div class="ticket-actions">'
      + '<input type="time" aria-label="Pickup time" data-time-for="' + esc(r.id) + '" value="' + esc(r.time || nowHHMM()) + '">'
      + '<button class="btn small" data-action="accept" data-id="' + esc(r.id) + '"' + (full ? ' disabled' : '') + '>Accept &amp; assign seat</button>'
      + '<button class="btn small danger" data-action="decline" data-id="' + esc(r.id) + '">Decline</button>'
      + '</div></div>';
  }

  function driverAcceptedTicket(r) {
    return '<div class="ticket">'
      + '<div class="ticket-top"><strong>Seat ' + r.seat + ' · ' + esc(r.name) + '</strong>'
      + '<span class="status accepted">' + esc(r.allottedTime) + '</span></div>'
      + '<div class="ticket-meta">' + esc(r.where) + ' → ' + esc(r.to) + '</div>'
      + '<div class="ticket-actions"><button class="btn small secondary" data-action="complete" data-id="' + esc(r.id) + '">Mark dropped off</button></div>'
      + '</div>';
  }

  function renderPassenger(all) {
    const pid = passengerId();
    const mine = all.filter((r) => r.passengerId === pid);
    $('myRequests').innerHTML = mine.length ? mine.map(passengerTicket).join('') : empty('No requests sent yet.');
  }

  function renderDriver(all) {
    const drv = read(KEYS.driver, null);
    const online = !!(drv && drv.online);
    $('driverSetup').hidden = online;
    $('driverLive').hidden = !online;

    if (!online) {
      $('driverRequests').innerHTML = empty('Go online to see requests on your route.');
      return;
    }

    const free = drv.seats.filter((s) => s === null).length;
    $('driverStatusText').textContent =
      drv.vehicle + ' on ' + drv.route + ' — ' + free + ' of ' + drv.totalSeats + ' seats free';

    $('seatGrid').innerHTML = drv.seats.map((occupant, i) => {
      const r = occupant && findReq(all, occupant);
      return '<div class="seat' + (r ? ' filled' : '') + '" title="' + (r ? esc(r.name) : 'Free') + '">'
        + (r ? esc(r.name.charAt(0).toUpperCase()) : (i + 1)) + '</div>';
    }).join('');

    const route = normRoute(drv.route);
    const accepted = all.filter((r) => r.status === 'accepted' && drv.seats.includes(r.id))
      .sort((a, b) => a.seat - b.seat);
    $('driverAccepted').innerHTML = accepted.length ? accepted.map(driverAcceptedTicket).join('') : empty('Nobody booked yet.');

    const pending = all.filter((r) => r.status === 'pending' && normRoute(r.route) === route);
    $('driverRequests').innerHTML = pending.length
      ? pending.map((r) => driverPendingTicket(r, free === 0)).join('')
      : empty('No pickup requests on this route right now.');
  }

  function renderAll() {
    const all = read(KEYS.requests, []);
    renderPassenger(all);
    renderDriver(all);
  }

  /* ---------- init ---------- */
  $('youMarker').style.left = (35 + Math.random() * 30) + '%';
  const savedName = read(KEYS.name, '');
  if (savedName) $('pName').value = savedName;

  // Keeps two open tabs in sync, which simulates two devices.
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === KEYS.requests || e.key === KEYS.driver) renderAll();
  });

  showTab(location.hash === '#driver' ? 'driver' : 'passenger');
})();
