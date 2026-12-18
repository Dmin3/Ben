import { describe, expect, it } from "vitest";
import { command, stages, transition, type Order } from "./workflow";

describe("order rejection and restoration", () => {
  for (const kind of Object.keys(stages) as Order["kind"][]) {
    for (const stage of stages[kind]) {
      it(kind + " " + stage, () => {
        const status = stage === "sample" ? "pending" : "active";
        const row = { kind, stage, status, version: 1, qcRequested: false };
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
