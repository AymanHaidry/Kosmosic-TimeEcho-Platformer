const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Entity {
  constructor(x = 0, y = 0, w = 16, h = 16, options = {}) {
    this.x = x; this.y = y; this.w = w; this.h = h;
    if (options && typeof options === 'object') Object.assign(this, options);
  }
}
class Platform extends Entity {
  constructor(x, y, w, h, options = {}) { super(x, y, w, h, options); }
}
class Switch extends Entity {
  constructor(x, y, id) { super(x, y, 20, 24); this.id = id; }
}
class Door extends Entity {
  constructor(x, y, w, h, id, timed = 0, requiresPlate = false) {
    super(x, y, w, h); this.id = id; this.timed = timed;
    this.requiresPlate = requiresPlate; this.fullHeight = true;
  }
}
class Spike extends Entity {}
class EchoWisp extends Entity {
  constructor(x, y, options = {}) { super(x, y, 24, 24, options); }
}
class ChronoSentinel extends Entity {
  constructor(x, y, options = {}) { super(x, y, 28, 36, options); }
}
class ParadoxBeast extends Entity {
  constructor(x, y, options = {}) { super(x, y, 48, 48, options); }
}
class TemporalSlime extends Entity {
  constructor(x, y, options = {}) { super(x, y, 24, 20, options); }
}
class VoidShade extends Entity {
  constructor(x, y, options = {}) { super(x, y, 28, 36, options); }
}
class Collectible extends Entity {
  constructor(x, y, type) { super(x, y, 16, 16); this.type = type; }
}
class Flag extends Entity {}
class PressurePlate extends Entity {
  constructor(x, y, id, required) { super(x, y, 30, 10); this.id = id; this.required = required; }
}
class Laser extends Entity {}
class Lava extends Entity {}

function loadLevels() {
  const TEP = {
    Platform, Switch, Door, Spike, EchoWisp, ChronoSentinel, ParadoxBeast,
    TemporalSlime, VoidShade, Collectible, Flag, PressurePlate, Laser, Lava,
    CONFIG: { THEMES: { cave: {}, sky_islands: {}, paradox_void: {} }, PETS: [] }
  };
  const context = {
    window: { TEP }, TEP, console, Math, Date, Number, Array, Object, JSON,
    String, Boolean, parseInt, isFinite
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'levels.js'), 'utf8');
  vm.runInNewContext(source, context, { filename: 'levels.js' });
  return TEP;
}

test('campaign loads all 20 levels with valid collections and coordinates', () => {
  const TEP = loadLevels();
  assert.equal(TEP.LEVELS.length, 20);
  for (const [index, level] of TEP.LEVELS.entries()) {
    assert.ok(Array.isArray(level.platforms) && level.platforms.length > 0, `level ${index + 1} platforms`);
    for (const key of ['switches', 'doors', 'enemies', 'spikes', 'pressurePlates', 'lasers', 'lava', 'coins', 'shards']) {
      assert.ok(Array.isArray(level[key]), `level ${index + 1} ${key}`);
    }
    for (const p of level.platforms) {
      assert.ok([p.x, p.y, p.w, p.h].every(Number.isFinite), `level ${index + 1} platform coordinates`);
      assert.ok(p.w >= 24 && p.h >= 8);
    }
  }
});

test('procedural generation is deterministic for the same seed', () => {
  const TEP = loadLevels();
  const a = TEP.generateLevel(27, 0x1234abcd, { theme: 'cave', diff: 0.7 });
  const b = TEP.generateLevel(27, 0x1234abcd, { theme: 'cave', diff: 0.7 });
  const shape = level => ({
    theme: level.theme,
    worldW: level.worldW,
    platforms: level.platforms.map(p => [p.x, p.y, p.w, p.h, !!p.moving]),
    coins: level.coins.map(c => [c.x, c.y, c.type]),
    switches: level.switches.map(s => [s.x, s.y, s.id])
  });
  assert.deepEqual(shape(a), shape(b));
});

test('procedural levels keep the elevated route within configured jump bounds', () => {
  const TEP = loadLevels();
  for (let seed = 1; seed <= 300; seed++) {
    const level = TEP.generateLevel(30, seed, { diff: 0.85 });
    const route = level.platforms
      .filter(p => p.y < 580)
      .sort((a, b) => a.x - b.x);
    assert.ok(route.length >= 5, `seed ${seed} route length`);
    for (let i = 1; i < route.length; i++) {
      const previous = route[i - 1];
      const current = route[i];
      const horizontalGap = current.x - (previous.x + previous.w);
      assert.ok(horizontalGap <= 180, `seed ${seed} gap ${horizontalGap}`);
      assert.ok(Math.abs(current.y - previous.y) <= 104, `seed ${seed} vertical delta`);
    }
    assert.equal(level.doors.length, 0, `seed ${seed} should not create a route-blocking door`);
    assert.equal(level.switches.length, 0, `seed ${seed} should not create orphan switches`);
    assert.ok(level.goalPos.every(Number.isFinite));
  }
});

test('invalid seeds fall back to a deterministic uint32 seed', () => {
  const TEP = loadLevels();
  const a = TEP.generateLevel(31, Number.NaN);
  const b = TEP.generateLevel(31, Number.NaN);
  assert.equal(a.seed, b.seed);
  assert.ok(Number.isInteger(a.seed) && a.seed >= 0 && a.seed <= 0xffffffff);
});


test('campaign controls are reachable and pressure plates are part of their gates', () => {
  const TEP = loadLevels();
  for (const [index, level] of TEP.LEVELS.entries()) {
    for (const sw of level.switches) {
      assert.ok(level.doors.some(door => door.id === sw.id), `level ${index + 1} switch ${sw.id} must control a gate`);
    }
    for (const door of level.doors) {
      const sw = level.switches.find(item => item.id === door.id);
      const plate = level.pressurePlates.find(item => item.id === door.id);
      assert.ok(sw || plate, `level ${index + 1} door ${door.id} has a control`);
      assert.ok(door.fullHeight, `level ${index + 1} door ${door.id} cannot be jumped over`);
      if (door.requiresPlate) assert.ok(sw && plate, `level ${index + 1} linked gate ${door.id} needs both controls`);
      if (sw) assert.ok(sw.x < door.x, `level ${index + 1} switch ${door.id} precedes its door`);
    }
    for (const plate of level.pressurePlates) {
      const door = level.doors.find(item => item.id === plate.id);
      assert.ok(door?.requiresPlate, `level ${index + 1} plate ${plate.id} must be required by its gate`);
      const support = level.platforms.find(p =>
        plate.x + plate.w > p.x && plate.x < p.x + p.w &&
        plate.y < p.y && plate.y + plate.h > p.y
      );
      assert.ok(support, `level ${index + 1} plate ${plate.id} overlaps a walkable platform top`);
    }
  }
});

test('generated campaign sectors force the player off the easy ground lane', () => {
  const TEP = loadLevels();
  for (let num = 11; num <= 20; num++) {
    const level = TEP.LEVELS[num - 1];
    const ground = level.platforms.filter(p => p.y === 580).sort((a, b) => a.x - b.x);
    assert.ok(ground.length >= 3, `level ${num} has a ground route`);
    for (let i = 1; i < ground.length; i++) {
      const gap = ground[i].x - (ground[i - 1].x + ground[i - 1].w);
      assert.ok(gap >= 210, `level ${num} ground gap is a deliberate obstacle: ${gap}`);
    }
  }
});
