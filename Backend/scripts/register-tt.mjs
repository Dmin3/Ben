// Run explicitly with reviewed JSON on stdin. No bank details in logs, migrations or command arguments.
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { z } from "zod";

const url = new URL(process.env.DATABASE_URL);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
if (!local && process.env.CONFIRM_TT_DATABASE !== url.hostname) throw new Error("Confirm database host first");
const field = z.string().trim().min(1).max(500);
const data = z.strictObject({
  bank:field, swift:field, account:field, holder:field, address:field, holderAddress:field,
}).parse(JSON.parse(readFileSync(0,"utf8")));
const sql = postgres(url.toString(),{ max:1 });
try {
  await sql.begin(async tx => {
    await tx`lock table remittance_accounts in share row exclusive mode`;
    const rows = await tx`select * from remittance_accounts where account=${data.account} and swift=${data.swift}`;
    if (rows.length > 1) throw new Error("Multiple matches; review manually");
    const [row] = rows;
    if (!row) {
      await tx`insert into remittance_accounts (bank,swift,account,holder,address,holder_address)
        values (${data.bank},${data.swift},${data.account},${data.holder},${data.address},${data.holderAddress})`;
    } else {
      if (row.bank !== data.bank || row.holder !== data.holder || row.address !== data.address ||
          (row.holder_address && row.holder_address !== data.holderAddress))
        throw new Error("Conflicting TT details; review manually");
      if (!row.holder_address) await tx`update remittance_accounts set holder_address=${data.holderAddress} where id=${row.id}`;
    }
    console.log(row ? "TT matched" : "TT inserted");
  });
} finally {
  await sql.end();
}
