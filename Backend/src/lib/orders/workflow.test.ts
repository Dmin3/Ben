import { describe, expect, it } from "vitest";
import { command, stages, transition, type Order } from "./workflow";

describe("order rejection and restoration", () => {
  for (const kind of Object.keys(stages) as Order["kind"][]) {
    for (const stage of stages[kind]) {
      it("reverts " + kind + " " + stage, () => {
        const row = { kind, stage, status: "active", version: 1, shipDate: null, quoteCny: null, qcRequested: true };
        const cmd = command.parse({ action: "revert", version: 1, message: "correction" });
        const index = stages[kind].indexOf(stage);
        if (index === 0) expect(() => transition(row, cmd)).toThrow();
        else
          expect({ ...row, ...transition(row, cmd) }).toMatchObject({
            stage: stages[kind][index - 1],
            status: "active",
            qcRequested: false,
          });
        for (const status of ["pending", "needs_info", "rejected", "completed"])
          expect(() => transition({ ...row, status }, cmd)).toThrow();
      });
      it(kind + " " + stage, () => {
        const status = stage === "sample" ? "pending" : "active";
        const row = { kind, stage, status, version: 1, shipDate: null, quoteCny: null, qcRequested: false };
        const reject = command.parse({ action: "reject", message: "pause", version: 1 });
        const restore = command.parse({ action: "restore", message: "resume", version: 2 });
        const rejected = { ...row, ...transition(row, reject), version: 2 };
        expect(rejected.status).toBe("rejected");
        expect({ ...rejected, ...transition(rejected, restore, status) }).toMatchObject({ stage, status });
        expect(() => transition(rejected, restore)).toThrow();
        expect(() => transition({ ...row, status: "completed" }, reject)).toThrow();
      });
    }
  }
});
