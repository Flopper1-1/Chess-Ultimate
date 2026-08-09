import assert from "node:assert/strict";
import test from "node:test";
import { EDITIONS, FINISHED_EDITIONS, LEGACY_EDITIONS, LEGACY_WARNING } from "../src/shared/modes";

test("launcher registry has four finished modes and three legacy experiments", () => {
  assert.equal(EDITIONS.length, 7);
  assert.deepEqual(FINISHED_EDITIONS.map(({ id }) => id), ["battle", "joker-classic", "crown-run", "regicide-eternal"]);
  assert.deepEqual(LEGACY_EDITIONS.map(({ id }) => id), ["wilderness", "terraria", "kerbal"]);
  assert.match(LEGACY_WARNING, /may never be completed/i);
});
