import { randomUUID } from "node:crypto";

export const areas = [
  "purchase", "oem", "orders", "qc", "factories", "notices", "invoices", "submissions", "certificates",
] as const;
export type StorageArea = typeof areas[number];

const pattern = new RegExp(
  `^ben/(?:${areas.join("|")})/(?:[0-9]{4}/(?:0[1-9]|1[0-2])/)?[a-f0-9-]{36}$`,
);

export function validKey(key: string) {
  return pattern.test(key);
}

// Until CloudFront requires signed URLs across ben/*, keep S3 writes inside
// the original two protected behaviors. Reads always follow the stored key.
export function newKey(area: StorageArea, driver: "s3" | "local") {
  if (!areas.includes(area)) throw new Error("Invalid storage area");
  const legacy = driver === "s3" && process.env.S3_DOMAIN_PREFIXES_ENABLED !== "true";
  const prefix = legacy ? (area === "purchase" || area === "oem" ? "purchase" : "invoices") : area;
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find(p => p.type === "year")!.value;
  const month = parts.find(p => p.type === "month")!.value;
  return `ben/${prefix}/${year}/${month}/${randomUUID()}`;
}
