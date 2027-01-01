'use strict';
// Small internal event bus. Every meaningful thing that happens in the hub is
// emitted here first, so later phases (friends, gifts, stars, shop, stories,
// radio, voice, games) can hook in without touching the core modules.
//
// Events (payloads in parentheses):
//   session:ready   (session)                    - guest or account fully identified
//   session:gone    (session)
//   room:join       (session, room)
//   room:leave      (session, room)
//   room:create     (room, session)
//   room:update     (room, session)
//   room:delete     (roomId, session)
//   message         (message, session, room)     - public room message
//   message:deleted (messageId, session, room)
//   pm              (pm, session)
//   mod:action      (entry, session, room)       - audit entry
//   ban             (ban, session, target)
//   users           (roomId)                     - presence changed
//   settings        (settings, session)

class Bus {
  constructor(log) {
    this.handlers = new Map();
    this.log = log || (() => {});
  }

  on(event, fn) {
    let set = this.handlers.get(event);
    if (!set) { set = new Set(); this.handlers.set(event, set); }
    set.add(fn);
    return () => set.delete(fn);
  }

  emit(event, ...args) {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try {
        fn(...args);
      } catch (err) {
        this.log('bus_error', { event, err: String((err && err.stack) || err) });
      }
    }
  }
}

module.exports = { Bus };
