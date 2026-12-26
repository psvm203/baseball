import { basePath, bags, fence, leg } from "./diamond.js";
import { ballAt, sampleAt, step, travel } from "./batted.js";
// Plays out a batted ball. Fielders, runners and the ball share one clock, so
// whatever happens on the field is also what goes into the record.
const tick = 1 / 30;
const longest = 20;
const [SS, B2, B3, B1, P, C] = [3, 4, 5, 6, 7, 8];
const outfielder = (f) => f.i < 3;

// How far the glove gets from the hips standing and diving, and how high.
const standReach = 0.95;
const diveReach = 2.36;
const catchTop = 3.3;
// Runners take their leads in bases.
const leads = [0.12, 0.2, 0.17];

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spot = ([x, z]) => ({ x, z });
const plates = bags.map(spot);
const bell = (random) => (random() + random() + random() - 1.5) * 2;

// Time to cover a distance, starting at speed v and building up to a top speed.
function sprint(distance, v, top, rate) {
  if (distance <= 0) return 0;
  let time = 0;
  if (v < 0) {
    time = -v / rate;
    distance += (v * v) / (2 * rate);
    v = 0;
  }
  const ramp = Math.max(0, top - v) / rate;
  const build = ((v + top) / 2) * ramp;
  return distance < build
    ? time + (Math.sqrt(v * v + 2 * rate * distance) - v) / rate
    : time + ramp + (distance - build) / top;
}

// batters and runners: { card, base, speed } with a speed of 0 to 1, batter last.
// fielders: { x, z, skill } in the order of diamond.js, with skills around 0.
export function playBall(
  {
    ball: batted,
    outs,
    runners: lineup,
    fielders: nine,
    slips,
    winning = Infinity,
  },
  random,
  film,
) {
  const homer = !!batted.homer;
  let now = 0,
    ended = homer ? Infinity : 0,
    out = outs;
  let path = batted.path,
    // Once the ball touches down, it can no longer be caught for an out.
    grounded = batted.type === "땅볼" || homer,
    plan = null,
    held = null,
    thrown = null,
    cover = [B1, B2, B3, C],
    cutoff = null,
    slipped = null,
    caught = null,
    // Who fielded it first, and whether a sure out at first was passed up.
    by = null,
    secured = 0,
    early = null,
    passedUp = false;
  const grounder = batted.type === "땅볼";
  const outsMade = [],
    runs = [],
    marks = [],
    // What the ball does: { t, path }, { t, held } or { t, thrown }.
    track = [{ t: 0, path }],
    frames = [];
  const mark = (type, more) => marks.push({ t: now, type, ...more });

  const fielders = nine.map(({ x, z, skill }, i) => ({
    i,
    x,
    z,
    skill,
    vx: 0,
    vz: 0,
    top: (i < 3 ? 5.1 : i === P ? 4.6 : i === C ? 4.8 : 5.3) + 0.25 * skill,
    arm: (i < 3 ? 15 : i === B1 ? 25 : 27) + skill,
    wake: (i === P ? 0.65 : i === C ? 0.6 : i < 3 ? 0.48 : 0.34) - 0.03 * skill,
    down: 0,
    goal: { x, z },
    angle: Math.atan2(-x, -z),
    ran: 0,
    acts: [],
  }));
  const runners = lineup.map(({ card, base, speed }) => ({
    card,
    from: base,
    goal: base,
    park: 0,
    at: base,
    s: base < 0 ? base : base + leads[base],
    // Baserunners are already moving off the bag as the pitch arrives.
    v: base < 0 ? 0 : 1.6,
    top: homer ? 8.6 : 5.3 + 2.6 * speed,
    wake: base < 0 ? 0.32 : 0.16,
    nerve: -0.02 + 0.2 * bell(random),
    over: 0,
    wide: 0,
    ran: 0,
    tries: 0,
    acts: [],
    must: false,
    out: 0,
    home: 0,
  }));
  const batter = runners.at(-1);
  for (const r of runners) {
    Object.assign(r, spot(basePath(r.s)));
    r.angle = Math.atan2(-r.x, -13 - r.z);
  }
  const alive = (r) => !r.out && !r.home;
  const ahead = (r) => {
    let lead = null;
    for (const other of runners)
      if (other !== r && other.from > r.from && alive(other))
        if (!lead || other.from < lead.from) lead = other;
    return lead;
  };
  const behind = (r) => runners.find((other) => other.from === r.from - 1);
  // A force holds only while everyone behind is still running.
  function forced(r, base = r.from + 1) {
    if (r.out || base !== r.from + 1 || r.at !== r.from) return false;
    return r === batter || chained(r);
  }
  function chained(r) {
    const next = behind(r);
    return !!next && !next.out && (next === batter || chained(next));
  }
  const onBase = (r, b) =>
    Math.abs(r.s - b) < 0.03 || (r === batter && b === 0 && r.over > 0);

  // Travel times.
  const fromNow = (time) => Math.max(0, time - now);
  function reach(f, to, short = 0) {
    const d = gap(f, to) - short;
    const v =
      d > 0.1 ? (f.vx * (to.x - f.x) + f.vz * (to.z - f.z)) / (d + short) : 0;
    return fromNow(Math.max(f.wake, f.down)) + sprint(d, v, f.top, 13);
  }
  const arrival = (r, b) =>
    now +
    fromNow(r.wake) +
    sprint(Math.abs(b - r.s) * leg, b >= r.s ? r.v : -r.v, r.top, 9);
  const coverTime = (b) => now + reach(fielders[cover[b]], plates[b], 0.7);

  const stepAt = (t) => Math.max(0, Math.ceil((t - path.start) / step));
  // The first moment a fielder can get a glove on the ball.
  function meet(f, short, air) {
    const land = path.landings[0] ?? path.end;
    const until = air ? land : path.end + 8;
    const top = air ? (outfielder(f) ? catchTop : 2.2) : 1.5;
    const soon = Math.max(f.wake, f.down, now);
    for (let i = stepAt(air || grounded ? now : land); ; i++) {
      let t = path.start + i * step;
      let b = sampleAt(path, i);
      if (t >= until) {
        // A ball in the air can be caught until the moment it lands.
        if (!air || t >= until + step) return null;
        t = until - 0.01;
        b = ballAt(path, t);
      }
      if (b.y > top) continue;
      // Rule out the far ones cheaply.
      if (gap(f, b) - short > (t - soon) * f.top) {
        if (t < path.end) continue;
        return { f, t: now + reach(f, b, short), b };
      }
      if (now + reach(f, b, short) <= t) return { f, t, b };
    }
  }
  // The place where a beaten fielder gets closest to the ball.
  function closest(f) {
    let best = null;
    for (let i = stepAt(now); ; i++) {
      const t = path.start + i * step;
      if (t >= Math.min(path.end, now + 3)) return best;
      const b = sampleAt(path, i);
      if (b.y > 1.6) continue;
      const late = now + reach(f, b, diveReach) - t;
      if (!best || late < best.late) best = { late, t, b };
    }
  }

  // Decide who goes after the ball and send everyone else where they belong.
  function deploy() {
    const ready = fielders.filter((f) => f.down <= now + 0.1);
    const first = (list) =>
      list
        .filter(Boolean)
        .reduce((a, b) => (b.t < a?.t ? b : a), list.find(Boolean));
    plan = null;
    const land = path.landings[0] ?? 0;
    if (!grounded && land > now) {
      const drop = ballAt(path, land - 0.02);
      const deep = Math.hypot(drop.x, drop.z) > 33;
      // The fielder with the most time to spare calls for it.
      let calling = -Infinity;
      for (const f of ready) {
        const play = meet(f, standReach, true);
        if (!play) continue;
        const spare =
          land -
          now -
          reach(f, drop, standReach) +
          (outfielder(f) && deep ? 0.6 : f.i === P ? -1 : f.i === C ? -0.5 : 0);
        if (spare > calling) {
          calling = spare;
          plan = { ...play, kind: "air" };
        }
      }
      if (!plan) {
        const play = first(ready.map((f) => meet(f, diveReach, true)));
        if (play) {
          const spare = land - now - reach(play.f, drop, diveReach);
          const chance = clamp(
            0.48 + 0.15 * play.f.skill + 1.2 * spare,
            0.15,
            0.9,
          );
          // A missed dive in the outfield is costly, so long shots are let go.
          if (!outfielder(play.f) || chance > 0.3 + 0.15 * random())
            plan = { ...play, kind: "dive", air: true, chance };
        }
      }
    }
    if (!plan) {
      plan = first(ready.map((f) => meet(f, standReach, false)));
      if (plan) plan.kind = "ground";
      // Lay out for a ball that would otherwise get through the infield.
      const stop = first(
        ready
          .filter((f) => !outfielder(f) && f.i !== C)
          .map((f) => meet(f, diveReach, false)),
      );
      if (stop && plan && stop.t < plan.t - 0.45 && stop.f !== plan.f)
        plan = {
          ...stop,
          kind: "dive",
          chance: clamp(0.52 + 0.14 * stop.f.skill, 0.2, 0.85),
        };
    }
    if (!plan) return;
    const f = plan.f;
    f.settle = plan.kind === "air" ? 0.3 : 0;
    assign(plan.b, f);
    for (const r of runners) read(r);
  }

  function assign(p, f) {
    const deep = outfielder(f);
    const second = f.i === SS ? B2 : f.i === B2 ? SS : p.x < 0 ? B2 : SS;
    cover = [B1, second, B3, C];
    if (f.i === B1) cover[0] = P;
    if (f.i === B3) cover[2] = second === B2 ? SS : P;
    if (f.i === C) cover[3] = P;
    cutoff = deep ? fielders[SS + B2 - second] : null;
    const r = Math.hypot(p.x, p.z) || 1;
    const beyond = (k) => {
      const far = Math.min(fence - 2, r + k) / r;
      return { x: p.x * far, z: p.z * far };
    };
    const wings = fielders
      .slice(0, 3)
      .filter((o) => o !== f)
      .sort((a, b) => gap(a, p) - gap(b, p));
    for (const o of fielders) {
      o.chase = null;
      if (o === f) continue;
      const base = cover.indexOf(o.i);
      if (base >= 0) {
        const [x, z] = bags[base];
        // Straddle the bag on the side the throw comes from.
        const d = gap(plates[base], p) || 1;
        o.goal = { x: x + ((p.x - x) / d) * 0.6, z: z + ((p.z - z) / d) * 0.6 };
      } else if (o === cutoff) {
        const to = runners.some((r) => alive(r) && r !== batter)
          ? plates[3]
          : plates[1];
        const d = gap(p, to) || 1;
        const k = Math.min(0.5, 15 / d);
        o.goal = { x: p.x + (to.x - p.x) * k, z: p.z + (to.z - p.z) * k };
      } else if (o === wings[0]) {
        o.goal = deep ? beyond(5) : beyond(Math.max(6, 36 - r));
        if (deep && gap(o.goal, p) < 3) o.goal.x += o.x < p.x ? -3 : 3;
      } else if (outfielder(o))
        o.goal = { x: o.x + (p.x - o.x) * 0.25, z: o.z + (p.z - o.z) * 0.2 };
      else if (o.i === P)
        // Back up the plate when a run is on its way.
        o.goal = runners.some((r) => alive(r) && r.from > 0)
          ? { x: p.x > 0 ? -1.5 : 1.5, z: 4.2 }
          : { x: p.x * 0.15, z: -11 };
      else o.goal = { x: o.x + (p.x - o.x) * 0.2, z: o.z + (p.z - o.z) * 0.2 };
      // Infielders go for the ball even when it is about to get past them.
      if (now < 0.1 && !outfielder(o) && o.i !== C && deep) {
        const try_ = closest(o);
        if (try_?.late < 1.1) o.chase = { ...try_, dive: try_.late < 0.32 };
      }
    }
  }

  // Runners read the ball off the bat, and again whenever the play changes.
  function read(r) {
    if (!alive(r) || homer) return;
    r.park = 0;
    if (grounded || (!plan.air && plan.kind !== "air")) return;
    if (outs === 2 || r === batter) return;
    // Go only as far as a retreat allows while the catch is in doubt.
    const f = plan.f;
    const slack =
      (settleTime(f) + throwTime(f, plan.b, plates[r.from]) - 0.85) * r.top;
    const sure = plan.kind === "air";
    const deep = Math.hypot(plan.b.x, plan.b.z) > 36;
    const tag =
      sure &&
      deep &&
      (r.from === 2 || (r.from === 1 && gap(plan.b, plates[2]) > 33));
    const far = !outfielder(f) ? leads[r.from] : sure ? 0.36 : 0.5;
    r.park = tag ? 0 : clamp(slack / leg, 0.06, far);
    if (r.from === 2 && !tag) r.park = Math.min(r.park, sure ? 0.1 : 0.3);
    r.goal = r.from;
  }
  // Throws take longer in the outfield, which is drawn shallower than life.
  // A long one goes through the cutoff man.
  const pace = (f) =>
    f === cutoff
      ? f.arm * (1 - 0.45 * clamp((Math.hypot(f.x, f.z) - 24) / 13))
      : f.arm;
  const relayed = (f, d) => outfielder(f) && !!cutoff && d > 50;
  function throwTime(f, from, to) {
    const d = gap(from, to);
    return relayed(f, d) ? 0.5 + d / f.arm : d / pace(f);
  }
  // Catch-to-release time.
  function settleTime(f, received = false) {
    const quick = received ? 0.58 : outfielder(f) ? 1 : 0.74;
    return quick - 0.03 * f.skill;
  }
  // The earliest the defense could have the ball at a base.
  function delivery(b) {
    let t, from, f;
    if (held) {
      f = held;
      t = Math.max(now, held.ready);
      from = held;
    } else if (thrown) {
      f = thrown.to;
      t = thrown.end + settleTime(f, true);
      from = thrown.b;
      if (thrown.base === b) return thrown.end;
    } else if (plan) {
      f = plan.f;
      t = plan.t + settleTime(f) + (plan.kind === "dive" ? 0.8 : 0);
      from = plan.b;
    } else return now + 3;
    const throwing = Math.max(t + throwTime(f, from, plates[b]), coverTime(b));
    const walking = held ? now + reach(held, plates[b], 0.7) : Infinity;
    return Math.min(throwing, walking);
  }

  function think(r) {
    if (!alive(r)) return;
    if (homer) {
      r.goal = 3;
      return;
    }
    if (now < r.wake) return;
    if (r.must) {
      r.goal = r.from;
      r.park = 0;
      if (r.s <= r.from + 0.01) r.must = false;
      return;
    }
    const lead = ahead(r);
    const limit = !lead ? 3 : lead.goal === 3 ? 3 : lead.goal - 1;
    if (r === batter) r.goal = Math.max(0, r.goal);
    // Nobody but the batter commits while a catch is still possible.
    const pending = !grounded && !caught && plan && plan.kind !== "ground";
    if (pending && outs < 2 && r !== batter) return;
    // With two outs at the pitch, everybody runs on contact.
    if (
      r.at === r.from &&
      !caught &&
      (outs === 2 || chained(r) || r === batter)
    )
      r.goal = Math.max(r.goal, r.from + 1);
    const next = r.goal + 1;
    if (pending && outs < 2) return;
    if (next <= 3 && next <= limit && r.s > r.goal - 0.36) {
      const spare = delivery(next) + 0.12 - arrival(r, next);
      if (spare > r.nerve + caution(r, next)) {
        r.goal = next;
        r.park = 0;
        r.tries++;
        return;
      }
    }
    // Turn back when the ball will clearly win and the last base is open.
    if (
      r.goal > r.at &&
      r.goal > 0 &&
      !forced(r, r.goal) &&
      r.s - r.at < 0.5 &&
      r.tries < 3 &&
      (!behind(r) ||
        !runners.some((o) => o !== r && alive(o) && o.goal === r.at))
    ) {
      const margin = delivery(r.goal) - arrival(r, r.goal);
      if (margin < -0.5 && arrival(r, r.at) + 0.1 < delivery(r.at)) {
        r.goal = r.at;
        r.tries = 3;
        r.wake = now + 0.1;
      }
    }
    // Round first on a hit until the ball comes back in.
    if (r === batter && r.goal === 0)
      r.park =
        plan && outfielder(plan.f) && (!held || outfielder(held)) && !lead0(r)
          ? 0.17
          : 0;
  }
  // How sure a runner wants to be of the next base. Two outs make a risky dash
  // home worthwhile, and a fly ball leaves time to judge the throw.
  function caution(r, next) {
    if (r === batter && next === 3) return 1.2;
    // Once the ball is in hand, a runner who has stopped stays put.
    if (secured && now > secured + 0.5 && onBase(r, r.goal) && r.v < 1)
      return 0.9;
    if (next === 3)
      return caught
        ? 0.25
        : grounder && !outfielder(plan.f)
          ? -0.2
          : out === 2
            ? 0.06
            : 0.18;
    if (next === 2) return grounder && !outfielder(plan.f) ? -0.08 : 0.2;
    return 0.19;
  }
  const lead0 = (r) => {
    const lead = ahead(r);
    return lead && lead.goal <= 0;
  };

  function retire(r, base, how, by) {
    if (!alive(r)) return;
    r.out = now;
    out++;
    outsMade.push({ r, base, how, by: by?.i, t: now });
    const { x, z } = how === "fly" ? by : r;
    mark("out", { how, base, id: r.card.id, name: r.card.name, out, x, z });
    if (out === 3) ended = now + 0.55;
  }

  function moveRunner(r) {
    if (r.out || (r.home && now > r.home + 1)) return;
    if (now < r.wake) return;
    const aim = r.home ? 3 : r.goal + r.park;
    const d = (aim - r.s) * leg;
    const base = r.goal;
    let top = r.top;
    // Ease into a base that nobody is throwing to.
    const play =
      (thrown && thrown.base === base) ||
      (held && gap(held, plates[base]) < 9) ||
      (held && held.intent?.base === base);
    if (
      !homer &&
      !play &&
      Math.abs(d) < 7 &&
      !(r === batter && base === 0 && !r.park)
    )
      top = Math.min(top, Math.sqrt(2 * 6 * Math.abs(d)) + 1);
    // Slide into a close play, given the speed and the room for it.
    if (
      play &&
      base > 0 &&
      r.at < base &&
      d < 4.4 &&
      d > 3.6 &&
      r.v > 4.5 &&
      !r.acts.length
    )
      r.acts.push({ kind: "slide", t: now, base, v: r.v });
    // Stay behind the runner in front.
    const lead = ahead(r);
    if (lead && !lead.must && d > 0 && lead.s - r.s < 0.16)
      top = Math.min(top, Math.max(0, lead.v - 0.2));
    if (r.over || r.home) {
      // Run through first base or the plate, then pull up.
      r.v = Math.max(0, r.v - 8 * tick);
      r.over += r.v * tick;
      r.ran += r.v * tick;
      return;
    }
    const want = Math.sign(d) * top;
    r.v += clamp(want - r.v, -9 * tick * (r.v * d < 0 ? 1.6 : 1), 9 * tick);
    if (
      Math.sign(r.v) === -Math.sign(d) ||
      Math.abs(d) > Math.abs(r.v) * tick
    ) {
      r.s += (r.v * tick) / leg;
      r.ran += Math.abs(r.v) * tick;
    } else {
      r.ran += Math.abs(d);
      r.s = aim;
      if (r === batter && base === 0 && !r.park && r.at < 0 && r.v > 3)
        r.over = 0.01;
      else if (base !== 3 && !(homer && base < 3)) r.v = 0;
    }
    const reached = Math.floor(r.s + 1e-6);
    if (reached > r.at) {
      r.at = reached;
      const close =
        !homer &&
        ((thrown?.base === reached && thrown.end - now < 0.5) ||
          (held && gap(held, plates[reached]) < 1.6 && now - held.since < 0.7));
      const step = { base: reached, id: r.card.id, name: r.card.name, close };
      // First base counts only once the ball has come down.
      if (grounded || caught || r !== batter) mark("reach", step);
      else early = step;
    }
    if (r.s >= 3 - 1e-6 && !r.home) {
      r.home = now;
      r.over = 0.01;
      runs.push({ r, t: now });
      mark("score", { base: 3, id: r.card.id, name: r.card.name });
      if (runs.length === winning && !homer) ended = now + 0.7;
    }
  }
  // Place a runner on the field, swinging wide around a base being rounded.
  function place(r) {
    const { x, z } = r;
    if (r.over) {
      const base = r.home ? 3 : 0;
      const a = plates[(base + 3) % 4],
        b = plates[base];
      r.x = b.x + ((b.x - a.x) / leg) * r.over;
      r.z = b.z + ((b.z - a.z) / leg) * r.over;
    } else {
      const near = Math.floor(r.s + 0.5);
      const rounding =
        near >= 0 && near < 3 && r.goal + 3 * r.park > near && r.v > 0;
      r.wide += clamp(Number(rounding) - r.wide, -2.5 * tick, 2.5 * tick);
      const wide =
        1.7 *
        r.wide *
        Math.sin(Math.PI * Math.min(1, 2 * Math.abs(r.s - near))) ** 2;
      const i = clamp(Math.floor(r.s), -1, 2);
      const a = plates[(i + 4) % 4],
        b = plates[i + 1];
      const [bx, bz] = basePath(r.s);
      // Outward is to the runner's right.
      r.x = bx - ((b.z - a.z) / leg) * wide;
      r.z = bz + ((b.x - a.x) / leg) * wide;
    }
    const dx = r.x - x,
      dz = r.z - z;
    const heading =
      Math.hypot(dx, dz) > 0.6 * tick
        ? Math.atan2(dx, dz)
        : Math.atan2(-r.x, -13 - r.z);
    const turn = heading - r.angle;
    r.angle += clamp(
      Math.atan2(Math.sin(turn), Math.cos(turn)),
      -10 * tick,
      10 * tick,
    );
  }

  function steer(f, to, speed) {
    const dx = to.x - f.x,
      dz = to.z - f.z;
    const d = Math.hypot(dx, dz);
    const top = Math.min(speed, Math.sqrt(2 * 11 * d));
    const wx = d > 0.02 ? (dx / d) * top : 0,
      wz = d > 0.02 ? (dz / d) * top : 0;
    const ax = wx - f.vx,
      az = wz - f.vz;
    const k = Math.min(1, (13 * tick) / (Math.hypot(ax, az) || 1));
    f.vx += ax * k;
    f.vz += az * k;
  }
  function moveFielder(f) {
    const speed = Math.hypot(f.vx, f.vz);
    if (now < f.wake || now < f.down) {
      const k = Math.max(0, 1 - (7 * tick) / (speed || 1));
      f.vx *= k;
      f.vz *= k;
    } else if (homer) {
      steer(f, f.goal, f.top);
    } else if (plan?.f === f && !held && !thrown) {
      const { b, t, kind } = plan;
      const short = kind === "dive" ? diveReach : 0.55;
      const d = gap(f, b);
      if (kind === "dive") {
        // Leave the ground at full speed, a body length short of the ball.
        const k = Math.max(0, 1 - short / (d || 1));
        const pace = clamp(
          ((d - short) / Math.max(tick, t - now)) * 1.02,
          0,
          f.top,
        );
        const dx = b.x - f.x,
          dz = b.z - f.z;
        if (k > 0) {
          const go = pace / (d || 1);
          const ax = dx * go - f.vx,
            az = dz * go - f.vz;
          const m = Math.min(1, (16 * tick) / (Math.hypot(ax, az) || 1));
          f.vx += ax * m;
          f.vz += az * m;
        }
      } else {
        // Run to the spot early and wait for the ball there.
        const from = kind === "air" ? { x: 0, z: 0 } : ballAt(path, t - 0.25);
        const back = gap(from, b) || 1;
        const keep = kind === "air" ? 0.35 : short;
        const to = {
          x: b.x - ((from.x - b.x) / back) * -keep,
          z: b.z - ((from.z - b.z) / back) * -keep,
        };
        const left = Math.max(tick, t - f.settle - now);
        const need = gap(f, to) / left;
        steer(
          f,
          to,
          need > 0.8 * f.top ? f.top : Math.max(need * 1.15, 0.78 * f.top),
        );
        if (need > 0.8 * f.top && gap(f, to) > 0.3) {
          // No time to slow down before the ball gets there.
          const d2 = gap(f, to);
          const k = Math.min(f.top, Math.hypot(f.vx, f.vz) + 13 * tick) / d2;
          f.vx = (to.x - f.x) * k;
          f.vz = (to.z - f.z) * k;
        }
      }
    } else if (held === f) {
      const go = f.intent?.carry ? plates[f.intent.base] : null;
      if (go) steer(f, go, f.top);
      else steer(f, f, 0);
    } else if (f.chase) {
      steer(f, f.chase.b, f.top);
      if (now >= f.chase.t) {
        if (f.chase.dive && !held && !thrown) {
          f.acts.push({ kind: "dive", t: now, up: now + 0.9 });
          f.down = now + 1.35;
        }
        f.chase = null;
      }
    } else steer(f, f.goal, 0.92 * f.top);
    f.x += f.vx * tick;
    f.z += f.vz * tick;
    const moved = Math.hypot(f.vx, f.vz);
    f.ran += moved * tick;
    // Face the way of a run, and otherwise the ball or the target of a throw.
    let to;
    if (moved > 1.8) to = { x: f.x + f.vx, z: f.z + f.vz };
    else if (held === f && f.intent) to = plates[f.intent.base] ?? f.intent.b;
    else if (held !== f) to = where();
    if (to && now > f.down && gap(f, to) > 0.5) {
      const turn = Math.atan2(to.x - f.x, to.z - f.z) - f.angle;
      f.angle += clamp(
        Math.atan2(Math.sin(turn), Math.cos(turn)),
        -11 * tick,
        11 * tick,
      );
    }
  }
  function where() {
    if (held) return held;
    if (!thrown) return ballAt(path, now);
    const u = clamp((now - thrown.t) / (thrown.end - thrown.t));
    return {
      x: thrown.a.x + (thrown.b.x - thrown.a.x) * u,
      z: thrown.a.z + (thrown.b.z - thrown.a.z) * u,
    };
  }

  function touchDown() {
    if (early) mark("reach", early);
    early = null;
    grounded = true;
  }
  function loose(from, vx, vz, height = 0.9) {
    path = travel({ x: from.x, y: height, z: from.z, vx, vy: 0.6, vz }, now);
    touchDown();
    held = thrown = null;
    track.push({ t: now, path });
    deploy();
  }
  function secure(f, kind) {
    by ??= f.i;
    secured ||= now;
    held = f;
    thrown = null;
    f.since = now;
    f.intent = null;
    f.ready =
      now + settleTime(f, kind === "throw") + (kind === "dive" ? 0.8 : 0);
    if (kind === "dive") {
      f.acts.push({ kind: "dive", t: now, up: now + 0.42 });
      f.down = now + 0.85;
    } else f.acts.push({ kind: kind === "ground" ? "scoop" : "glove", t: now });
    track.push({ t: now, held: f.i });
  }
  function field() {
    const { f, kind, air, chance } = plan;
    if (kind === "dive" && random() >= chance) {
      f.acts.push({ kind: "dive", t: now, up: now + 0.9 });
      f.down = now + 1.35;
      mark("miss", { by: f.i });
      return deploy();
    }
    const fly = kind === "air" || !!air;
    const routine = kind === "air" || (kind === "ground" && !outfielder(f));
    if (routine && !slipped && random() < slips) {
      slipped = f;
      const wild = kind === "ground" && random() < 0.4;
      if (!wild) {
        mark("error", { by: f.i, x: f.x, z: f.z });
        f.acts.push({ kind: "bobble", t: now });
        f.down = now + 0.45;
        const angle = random() * Math.PI * 2;
        return loose(
          f,
          Math.sin(angle) * 3.5,
          Math.cos(angle) * 3.5,
          fly ? 1.6 : 0.4,
        );
      }
      f.wild = true;
    }
    secure(f, kind);
    if (!fly) return;
    caught = f;
    mark("catch", { by: f.i, dive: kind === "dive" });
    retire(batter, -1, "fly", f);
    for (const r of runners)
      if (alive(r)) {
        r.must = r.s > r.from + 0.01;
        r.goal = r.from;
        r.park = 0;
        r.wake = now + 0.12;
      }
  }

  // Weigh every base by the chance of an out and what that out is worth.
  function choose(f) {
    let best = null;
    const ready = Math.max(now, f.ready, f.down);
    for (let b = 0; b < 4; b++) {
      const d = gap(f, plates[b]);
      const walking =
        d < 11 ? now + fromNow(f.down) + reach(f, plates[b], 0.7) : Infinity;
      const throwing =
        cover[b] === f.i || d < 2
          ? Infinity
          : Math.max(ready + throwTime(f, f, plates[b]), coverTime(b));
      const there = Math.min(walking, throwing);
      if (there === Infinity) continue;
      for (const r of runners) {
        if (!alive(r) || r.goal !== b || onBase(r, b)) continue;
        // Outfielders do not go for the batter at first.
        if (r === batter && b === 0 && outfielder(f)) continue;
        const free = (forced(r, b) && !caught) || r.must;
        const margin = arrival(r, b) - there - (free ? 0.04 : 0.2);
        const chance = 1 / (1 + Math.exp(-margin / 0.12));
        let worth = out === 2 && b === 0 ? 1.15 : 1;
        if (b === 3) worth = winning === 1 ? 6 : out === 2 ? 1 : 1.4;
        else if (out < 2 && b === 2) worth = 1.2;
        else if (out < 2 && b === 1 && !caught)
          // A quick force at second leaves time to turn two.
          worth =
            1.12 + clamp((arrival(batter, 0) - there - 1.1) * 0.8, 0, 0.35);
        // Try for the plate even when the runner should beat the throw.
        const hope = b === 3 && margin > -0.7 ? 0.301 : 0;
        const value = Math.max(chance * worth, hope);
        if (value > (best?.value ?? 0.3))
          best = { base: b, value, chance, carry: walking <= throwing };
      }
    }
    return best;
  }
  function decide() {
    const f = held;
    const best = choose(f);
    if (best && f.intent?.base !== best.base) {
      f.ready = Math.max(f.ready, now + (now - f.since > 0.2 ? 0.25 : 0));
      f.windup ??= now;
    }
    f.intent = best;
    if (best) {
      if (!best.carry && now >= Math.max(f.ready, f.down))
        throwTo(f, best.base);
      return;
    }
    f.windup = null;
    // With no play left, get the ball back to the infield.
    if (outfielder(f) && now >= f.ready && now >= f.down) throwTo(f, null);
  }

  function throwTo(f, target) {
    if (target > 0 && !caught && batter.credit === undefined) {
      // Bases taken on a throw to another runner do not count as part of a hit.
      batter.credit = Math.max(0, batter.goal);
      passedUp =
        !outfielder(f) &&
        batter.at < 0 &&
        now + throwTime(f, f, plates[0]) < arrival(batter, 0) - 0.35;
    }
    const base =
      target !== null && relayed(f, gap(f, plates[target])) ? null : target;
    const to =
      base === null ? (cutoff ?? fielders[cover[1]]) : fielders[cover[base]];
    const b = base === null ? { x: to.x, z: to.z } : { ...plates[base] };
    const a = { x: f.x, z: f.z };
    // Nobody hurries when there is no play to make.
    const speed = target === null ? f.arm * 0.85 : pace(f);
    const arrives = now + Math.max(0.18, gap(a, b) / speed);
    const end = base === null ? arrives : Math.max(arrives, coverTime(base));
    thrown = {
      t: now,
      end,
      a,
      b,
      base,
      f,
      to,
      wild: !!f.wild && base !== null,
    };
    if (thrown.wild) f.wild = false;
    if (base === null) to.goal = { ...b };
    f.acts.push({
      kind: "throw",
      t: now,
      start: Math.max(f.since, f.ready - 0.62),
    });
    f.intent = null;
    f.goal = { ...a };
    held = null;
    mark("throw", { by: f.i, base: target });
    track.push({ t: now, thrown: { a, b, end, to: to.i } });
  }
  function receive() {
    const { to, base, a, b, wild, f } = thrown;
    if (wild) {
      mark("error", { by: f.i, x: f.x, z: f.z });
      const d = gap(a, b) || 1;
      to.acts.push({ kind: "glove", t: now });
      return loose(b, ((b.x - a.x) / d) * 11, ((b.z - a.z) / d) * 11, 1.4);
    }
    secure(to, "throw");
    if (base !== null) to.goal = plates[base];
  }

  // Outs on the bases, judged after the runners have moved.
  function judge() {
    if (!held || out >= 3) return;
    for (const r of [...runners].reverse()) {
      if (!alive(r) || out >= 3) continue;
      const base = r.goal;
      if (base < 0 || onBase(r, base)) continue;
      const touching = gap(held, plates[base]) < 1.05;
      if (touching && r.must) retire(r, base, "appeal", held);
      else if (touching && forced(r, base) && !caught)
        retire(r, base, "force", held);
      else if (now - held.since > 0.09 && now >= held.down) {
        if (r.at >= 0 && Math.abs(r.s - r.at) < 0.03) continue;
        if (gap(held, r) < 1.5) {
          held.acts.push({ kind: "tag", t: now });
          retire(r, base, "tag", held);
        }
      }
    }
  }
  const settled = (r) =>
    !alive(r) ||
    (r.over > 0 && r.at >= 0) ||
    (Math.abs(r.s - r.goal - r.park) < 0.01 && Math.abs(r.v) < 0.5) ||
    // Standing off the bag with the ball in the infield is fine.
    (!r.must && r.goal === r.at && Math.abs(r.s - r.goal) < 0.2 && r.v <= 0);

  function shoot() {
    if (!film) return;
    frames.push({
      f: fielders.map((f) => [
        f.x,
        f.z,
        f.angle,
        f.ran,
        Math.hypot(f.vx, f.vz),
      ]),
      r: runners.map((r) => {
        // Leave time to finish a slide.
        const more = r.acts.length ? 0.6 : 0;
        if (
          (r.out && now > r.out + 0.7 + more) ||
          (r.home && now > r.home + 0.8 + more)
        )
          return null;
        return [r.x, r.z, r.angle, r.ran, r.out ? 0 : Math.abs(r.v)];
      }),
    });
  }

  if (homer) {
    // Drift back to the wall and watch it leave.
    const target = ballAt(path, path.end);
    const r = Math.hypot(target.x, target.z);
    for (const f of fielders)
      if (outfielder(f)) {
        const near = gap(f, target) < 30;
        const k = (near ? fence - 1.6 : 0) / r;
        f.goal = near
          ? { x: target.x * k + (f.x - target.x) * 0.15, z: target.z * k }
          : {
              x: f.x + (target.x - f.x) * 0.2,
              z: f.z + (target.z - f.z) * 0.1,
            };
        const far = Math.hypot(f.goal.x, f.goal.z);
        if (far > fence - 1.6) {
          f.goal.x *= (fence - 1.6) / far;
          f.goal.z *= (fence - 1.6) / far;
        }
      }
  } else deploy();
  const landed = homer ? [] : [...path.landings];
  const won = () => !homer && runs.length >= winning;
  while (now < longest) {
    shoot();
    if (ended && now >= ended) break;
    now += tick;
    if (
      !homer &&
      !held &&
      !thrown &&
      !grounded &&
      now >= (path.landings[0] ?? 0)
    ) {
      touchDown();
      for (const r of runners) read(r);
    }
    if (out < 3) for (const r of runners) think(r);
    for (const f of fielders) moveFielder(f);
    for (const r of runners) {
      moveRunner(r);
      if (!r.out) place(r);
    }
    if (won()) continue;
    if (homer) {
      if (batter.home) ended = Math.min(ended, now + 0.5);
      continue;
    }
    if (out >= 3) continue;
    if (thrown) {
      if (now >= thrown.end) receive();
    } else if (!held) {
      if (!plan) deploy();
      else if (now >= plan.t) field();
    }
    judge();
    if (out >= 3) continue;
    if (held) decide();
    if (!ended && held && runners.every(settled)) {
      if (!runners.some(alive)) ended = now + 0.6;
      else if (!outfielder(held) && !held.intent) ended = now + 0.5;
    } else if (ended && !won() && !runners.every(settled)) ended = 0;
  }

  return tally();

  function tally() {
    const last = outsMade.at(-1);
    // A run does not count if the inning ends on a force or before first base.
    const erased =
      out === 3 &&
      last &&
      (last.how !== "tag" || (last.r === batter && batter.at < 0));
    const scored = erased
      ? []
      : runs.filter((run) => run.r.home <= (out === 3 ? last.t : Infinity));
    // Show only the runs that count.
    for (const m of marks)
      if (
        m.type === "score" &&
        !scored.some((run) => run.t === m.t && run.r.card.id === m.id)
      )
        m.type = "cross";
    const bases = [null, null, null];
    for (const r of runners)
      if (alive(r) && r.at >= 0 && r.at < 3) bases[r.at] = r.card;
    return {
      homer,
      outs: outsMade,
      scored: scored.map((run) => run.r.card),
      bases,
      batter,
      by,
      passedUp,
      slipped,
      caught,
      marks,
      time: now,
      frames,
      tick,
      track,
      landed,
      fielders,
      runners,
      plan,
    };
  }
}
