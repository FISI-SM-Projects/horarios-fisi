import { describe, expect, it } from "bun:test";
import { isAppRole, resolveScheduleIdentity } from "./schedule-identity";

describe("schedule-identity", () => {
  it("validates app roles correctly", () => {
    expect(isAppRole("docente")).toBe(true);
    expect(isAppRole("direccion")).toBe(true);
    expect(isAppRole("admin")).toBe(true);
    expect(isAppRole("other")).toBe(false);
  });

  it("returns null when there is no request session context", async () => {
    const identity = await resolveScheduleIdentity();
    expect(identity).toBeNull();
  });
});
