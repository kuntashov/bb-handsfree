import test from "node:test";
import assert from "node:assert/strict";
import { parseOrbPosition } from "../ui/voice-orb-position.ts";

test("only versioned finite normalized orb positions restore; malformed data defaults bottom-right", () => {
  assert.deepEqual(parseOrbPosition('{"version":1,"x":0.25,"y":0.75}'), { version: 1, x: 0.25, y: 0.75 });
  for (const value of [null, "bad json", "null", "[]", "{}", '{"version":2,"x":0,"y":0}', '{"version":1,"x":"0","y":0}', '{"version":1,"x":-0.01,"y":0}', '{"version":1,"x":0,"y":1.01}', '{"version":1,"x":1e999,"y":0}']) {
    assert.deepEqual(parseOrbPosition(value), { version: 1, x: 1, y: 1 }, String(value));
  }
});

test("orb geometry preserves normalized travel, clamps edges, and stays finite without travel", async () => {
  const { orbRect, positionFromPoint } = await import("../ui/voice-orb-position.ts");
  assert.deepEqual(orbRect({ version: 1, x: 1, y: 1 }, { width: 800, height: 600 }), { x: 728, y: 528, size: 56 });
  assert.deepEqual(orbRect({ version: 1, x: 0.5, y: 0.5 }, { width: 400, height: 200 }), { x: 172, y: 72, size: 56 });
  assert.deepEqual(positionFromPoint({ x: -100, y: 1000 }, { width: 800, height: 600 }), { version: 1, x: 0, y: 1 });
  assert.deepEqual(orbRect({ version: 1, x: 1, y: 1 }, { width: 40, height: 40 }), { x: 0, y: 0, size: 40 });
  assert.deepEqual(positionFromPoint({ x: 200, y: -40 }, { width: 56, height: 56 }), { version: 1, x: 0, y: 0 });
});

test("controls flip below a top-edge orb and use a bounded side panel in a short viewport", async () => {
  const { controlsRect } = await import("../ui/voice-orb-position.ts");
  const top = controlsRect({ x: 728, y: 16, size: 56 }, { width: 800, height: 600 }, 160);
  assert.deepEqual(top, { left: 528, top: 80, width: 256, maxHeight: 504 });
  const short = controlsRect({ x: 728, y: 48, size: 56 }, { width: 800, height: 120 }, 160);
  assert.deepEqual(short, { left: 464, top: 16, width: 256, maxHeight: 88 });
  const narrow = controlsRect({ x: 16, y: 328, size: 56 }, { width: 88, height: 400 }, 160);
  assert.deepEqual(narrow, { left: 16, top: 160, width: 56, maxHeight: 304 });
});
