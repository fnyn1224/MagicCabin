// NEW is a presentation state of an unread message. Each ID is stored only once.
const key = 'mc-unread-v1';
const validID = (id) => typeof id === 'string' && id.length > 0 && id.length <= 128;

export function parseState(raw) {
  try {
    const state = JSON.parse(raw);
    if (!Number.isSafeInteger(state.rev) || state.rev < 0) return null;
    if (
      state.head !== null &&
      (!validID(state.head.id) || !Number.isSafeInteger(state.head.timestamp))
    )
      return null;
    const { fresh, dots } = state;
    if (!Array.isArray(fresh) || !Array.isArray(dots) || fresh.length + dots.length > 500)
      return null;
    const ids = [...fresh, ...dots];
    if (!ids.every(validID) || new Set(ids).size !== ids.length) return null;
    const head = state.head && { id: state.head.id, timestamp: state.head.timestamp };
    if (head && state.head.ties !== undefined) {
      const ties = state.head.ties;
      if (!Array.isArray(ties) || ties.length > 499 || !ties.every(validID)) return null;
      head.ties = ties;
    }
    return { rev: state.rev, head, fresh, dots };
  } catch {
    return null;
  }
}

export function reconcile(prev, { rev, messages }, own, known) {
  // A slow tab must never overwrite a newer snapshot from the same browser.
  if (prev && rev < prev.rev) return prev;
  const fresh = new Set(prev?.fresh);
  const dots = new Set(prev?.dots);
  const head = prev?.head;
  const boundary = head ? messages.findIndex((m) => m.id === head.id) : -1;
  const ties = new Set(head?.ties);
  const next = { rev, head: null, fresh: [], dots: [] };
  if (messages.length) {
    const { id, timestamp } = messages[0];
    next.head = { id, timestamp };
    // Keep only ties at the cursor so removing the head offline cannot hide
    // messages arriving in the very same millisecond.
    const peers = messages
      .slice(1)
      .filter((m) => m.timestamp === timestamp)
      .map((m) => m.id);
    if (peers.length) next.head.ties = peers;
  }
  messages.forEach(({ id, timestamp }, i) => {
    if (own.has(id)) return;
    if (dots.has(id)) next.dots.push(id);
    else if (fresh.has(id)) next.fresh.push(id);
    else if (prev && prev.rev < rev) {
      // In memory membership is exact. After a restart, ordered IDs break timestamp
      // ties; fall back to the server timestamp if the previous head was removed.
      const arrived =
        known?.rev === prev.rev
          ? !known.ids.has(id)
          : boundary !== -1
            ? i < boundary
            : !head ||
              timestamp > head.timestamp ||
              (timestamp === head.timestamp && !ties.has(id));
      if (arrived) next.fresh.push(id);
    }
  });
  return next;
}

export function acknowledge(state, ids, seenOnly = false) {
  if (!state) return null;
  const fresh = state.fresh.filter((id) => !ids.has(id));
  const dots = seenOnly
    ? state.dots.concat(state.fresh.filter((id) => ids.has(id)))
    : state.dots.filter((id) => !ids.has(id));
  return { ...state, fresh, dots };
}

// Serialize read-modify-write across tabs. A storage failure must not affect chat.
export function inbox(personal, changed, fallback) {
  let state = null;
  let persistent = personal;
  let stopped = false;
  function disableStorage() {
    if (!persistent) return;
    persistent = false;
    fallback();
  }
  function load() {
    if (!persistent) return;
    try {
      const raw = localStorage.getItem(key);
      const saved = parseState(raw);
      if (saved && (!state || saved.rev >= state.rev)) state = saved;
      return raw;
    } catch {
      disableStorage();
    }
  }
  function update(fn) {
    function run() {
      if (stopped) return;
      const raw = load();
      state = fn(state);
      if (!state) return;
      if (persistent) {
        try {
          const value = JSON.stringify(state);
          if (raw !== value) localStorage.setItem(key, value);
        } catch {
          disableStorage();
        }
      }
      changed(state);
    }
    if (!persistent) return run();
    let locks;
    try {
      locks = navigator.locks;
    } catch {
      disableStorage();
    }
    if (!locks) return run();
    // A denied lock falls back to in-page updates. Do not replay a transaction
    // if a render error happened after the callback already ran.
    let acquired = false;
    return locks
      .request(key, () => {
        acquired = true;
        run();
      })
      .catch((error) => {
        if (acquired) throw error;
        if (stopped) return;
        disableStorage();
        run();
      });
  }
  function receive(event) {
    if (!persistent || !state || (event.key !== key && event.key !== null)) return;
    // Never echo a storage event back or recreate data cleared in another tab.
    if (event.newValue === null) {
      persistent = false;
      return;
    }
    load();
    changed(state);
  }
  if (personal) window.addEventListener('storage', receive);
  return {
    sync: (snapshot, own, known) => update((prev) => reconcile(prev, snapshot, own, known)),
    read: (ids) => update((prev) => acknowledge(prev, ids)),
    seen: (ids) => update((prev) => acknowledge(prev, ids, true)),
    close() {
      stopped = true;
      window.removeEventListener('storage', receive);
    },
  };
}

// Measure against the scrolling list, not the entire window. A full-height
// message only needs to cover half of the available viewport.
export function visibleEnough(card, area) {
  const height = Math.min(card.height, area.height);
  return (
    height > 0 && Math.min(card.bottom, area.bottom) - Math.max(card.top, area.top) >= height / 2
  );
}

const newDuration = 30_000;
const idleDuration = 30_000;

export function watchNew(flow, panel, session) {
  let focused = document.hasFocus();
  let activeUntil = focused && !document.hidden ? performance.now() + idleDuration : 0;
  const inputs = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
  const clocks = new Map();
  let frame,
    timer,
    stopped = false;
  function measure(resume = false) {
    cancelAnimationFrame(frame);
    frame = null;
    clearTimeout(timer);
    if (stopped) return;
    const now = performance.now();
    const previousDeadline = activeUntil;
    if (resume === true) activeUntil = now + idleDuration;
    const paused = !focused || document.hidden || panel.open;
    const idle = now >= activeUntil;
    const area = !paused && flow.getBoundingClientRect();
    const due = new Set();
    let wait = Infinity;
    for (const [id, clock] of clocks) {
      if (!session.fresh.has(id)) {
        clocks.delete(id);
        continue;
      }
      // A suspended tab may wake long after the idle deadline.
      if (clock.start != null) clock.left -= Math.min(now, previousDeadline) - clock.start;
      clock.start = null;
      if (paused) continue;
      const card = session.cards.get(id);
      if (!card || !visibleEnough(card.getBoundingClientRect(), area)) {
        clock.left = newDuration;
      } else if (clock.left <= 0) {
        due.add(id);
        clocks.delete(id);
      } else if (!idle) {
        clock.start = now;
        wait = Math.min(wait, clock.left, activeUntil - now);
      }
    }
    if (wait < Infinity) timer = setTimeout(measure, Math.ceil(wait));
    if (due.size) session.inbox.seen(due);
  }
  function schedule() {
    if (!stopped && frame == null && clocks.size) frame = requestAnimationFrame(measure);
  }
  function activity(event) {
    if (!event.isTrusted || !focused || document.hidden) return;
    const now = performance.now();
    // Settle the old interval before extending it. Pointer movement while
    // already active only updates a deadline and never forces layout.
    if (now >= activeUntil && clocks.size) measure(true);
    else activeUntil = now + idleDuration;
  }
  function focusChanged(event) {
    focused = event.type === 'focus';
    measure();
  }
  for (const type of inputs)
    window.addEventListener(type, activity, { passive: true, capture: true });
  window.addEventListener('focus', focusChanged);
  window.addEventListener('blur', focusChanged);
  const sizes = new ResizeObserver(schedule);
  sizes.observe(flow);
  sizes.observe(flow.firstElementChild);
  const dialog = new MutationObserver(measure);
  dialog.observe(panel, { attributes: true, attributeFilter: ['open'] });
  flow.addEventListener('scroll', schedule, { passive: true });
  document.addEventListener('visibilitychange', measure);
  return {
    refresh() {
      for (const id of session.fresh)
        if (!clocks.has(id)) clocks.set(id, { left: newDuration, start: null });
      schedule();
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      for (const type of inputs) window.removeEventListener(type, activity, true);
      window.removeEventListener('focus', focusChanged);
      window.removeEventListener('blur', focusChanged);
      dialog.disconnect();
      sizes.disconnect();
      flow.removeEventListener('scroll', schedule);
      document.removeEventListener('visibilitychange', measure);
    },
  };
}
