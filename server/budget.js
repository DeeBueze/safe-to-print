// Spending limits, so visitors to the public page cannot use up the AI key.
// When a limit is reached the page keeps working with simple word rules, and
// the label on the screen changes to say so.

const HOUR = 3600e3;

export class Budget {
  // perVisitor: AI calls per address per hour. perDay: AI calls for everyone.
  constructor({ perVisitor = 400, perDay = 6000, clock = Date.now } = {}) {
    Object.assign(this, { perVisitor, perDay, clock });
    this.seen = new Map(); this.day = { start: clock(), used: 0 };
  }

  #count(who) {
    const now = this.clock();
    if (now - this.day.start >= 24 * HOUR) this.day = { start: now, used: 0 };
    let v = this.seen.get(who);
    if (!v || now - v.start >= HOUR) {
      if (this.seen.size > 5000) for (const [k, x] of this.seen) if (now - x.start >= HOUR) this.seen.delete(k);
      this.seen.set(who, v = { start: now, used: 0 });
    }
    return v;
  }

  left(who) { const v = this.#count(who); return Math.min(this.perVisitor - v.used, this.perDay - this.day.used); }
  spend(who) { const v = this.#count(who); if (this.left(who) <= 0) return false; v.used++; this.day.used++; return true; }

}
