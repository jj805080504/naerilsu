import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";

const vehiclesData = JSON.parse(
  fs.readFileSync(path.resolve("src/data/vehicles.json"), "utf8")
);
const vehicles = vehiclesData.vehicles;
const bySlug = (slug) => vehicles.find((v) => v.slug === slug);

// Mirror core pure formulas for zero-transpile node:test execution
function calcGap(bayCm, myWidthMm, neighborWidthMm, shiftCm = 0) {
  const rawMm = bayCm * 10 - (myWidthMm + neighborWidthMm) / 2 - shiftCm * 10;
  return Math.max(0, Math.round(rawMm) / 10);
}

test("Model Y next to Sorento in 230cm bay gives 39.0cm gap (38.95cm)", () => {
  const modelY = bySlug("tesla-model-y");
  const sorento = bySlug("kia-sorento");
  const gap = calcGap(230, modelY.width_mm, sorento.width_mm, 0);
  assert.equal(gap, 39.0);
  assert.ok(gap < 44, "Infant carrier (44cm) cannot pass through 39cm gap");
});

test("Changing 230cm to 250cm opens Model Y + Sorento gap to 59.0cm", () => {
  const modelY = bySlug("tesla-model-y");
  const sorento = bySlug("kia-sorento");
  const gap = calcGap(250, modelY.width_mm, sorento.width_mm, 0);
  assert.equal(gap, 59.0);
  assert.ok(gap > 44, "Infant carrier passes comfortably in 250cm bay");
});

test("Dragging neighbor 10cm closer drops 39.0cm gap to 29.0cm", () => {
  const modelY = bySlug("tesla-model-y");
  const sorento = bySlug("kia-sorento");
  const gap = calcGap(230, modelY.width_mm, sorento.width_mm, 10);
  assert.equal(gap, 29.0);
});

test("Ray EV has passenger-side-only sliding rear door and 55.3cm gap beside Sorento, but exceeds 1,550mm mechanical tower", () => {
  const rayEv = bySlug("kia-ray-ev");
  const sorento = bySlug("kia-sorento");
  assert.equal(rayEv.rear_door_type, "sliding-passenger-only");
  const gap = calcGap(230, rayEv.width_mm, sorento.width_mm, 0);
  assert.equal(gap, 55.3);
  assert.ok(rayEv.height_min_mm > 1550, "Ray EV 1,710mm exceeds old medium 1,550mm tower");
});

test("Carnival has dual sliding rear doors yet still leaves only 35.3cm (<44cm carseat) beside Sorento in 230cm bay", () => {
  const carnival = bySlug("kia-carnival");
  const sorento = bySlug("kia-sorento");
  assert.equal(carnival.rear_door_type, "sliding");
  const gap = calcGap(230, carnival.width_mm, sorento.width_mm, 0);
  assert.equal(gap, 35.3);
  assert.ok(gap < 44, "Carnival 35.3cm gap cannot pass 44cm infant carseat even with sliding door");
});

test("Every vehicle in vehicles.json has valid sourced specs and non-empty aliases", () => {
  assert.ok(vehicles.length >= 25);
  for (const v of vehicles) {
    assert.ok(v.slug && v.name && v.spec_url.startsWith("https://"), `Missing URL for ${v.slug}`);
    assert.ok(v.width_mm >= 1400 && v.width_mm <= 2200, `Invalid width for ${v.slug}`);
    assert.ok(v.height_min_mm <= v.height_max_mm, `Height range invalid for ${v.slug}`);
    assert.ok(v.weight_min_kg <= v.weight_max_kg, `Weight range invalid for ${v.slug}`);
    assert.ok(Array.isArray(v.aliases) && v.aliases.length > 0);
  }
});
