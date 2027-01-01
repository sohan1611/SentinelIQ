import { describe, expect, it } from "vitest";
import { gaugeArc } from "./IntegrityGauge";

describe("gaugeArc", () => {
  it.each([
    [0, 0],
    [50, 0.375],
    [100, 0.75],
    [-10, 0],
    [110, 0.75],
  ])("draws the correct fill at %s percent", (progress, fillFraction) => {
    const radius = 90;
    const circumference = 2 * Math.PI * radius;
    const { trackDasharray, fillDasharray } = gaugeArc(progress, radius);
    const [track, gap] = trackDasharray.split(" ").map(Number);
    const [fill, fillGap] = fillDasharray.split(" ").map(Number);

    expect(track).toBeCloseTo(0.75 * circumference);
    expect(gap).toBeCloseTo(0.25 * circumference);
    expect(fill).toBeCloseTo(fillFraction * circumference);
    expect(fillGap).toBeCloseTo(circumference);
  });
});
