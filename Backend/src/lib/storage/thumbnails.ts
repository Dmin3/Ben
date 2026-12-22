import { and, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { getDb } from "@/db/client";
import { purchaseImages, oemPhotos } from "@/db/schema";
import { AppError } from "@/lib/http";
import { cleanupObject, readObject, storeObject } from "./objects";
import { signedFileUrl } from "./cloudfront";

type Image = { objectKey: string | null; contentBase64: string | null; thumbnailKey: string | null };
type Area = "purchase" | "oem";
const inFlight = new Map<string,Promise<string>>();

// Serialize decoding on small app instances. Only the persisted thumbnail survives a restart.
let queue = Promise.resolve();
async function generate(area: Area, id: string, image: Image) {
  const source = await readObject(image);
  const bytes = await sharp(source, { limitInputPixels: 32_000_000 })
    .rotate().resize(360,360,{fit:"inside",withoutEnlargement:true})
    .webp({quality:78}).toBuffer()
    .catch(() => { throw new AppError(422,"INVALID_IMAGE","미리보기를 만들 수 없는 사진입니다."); });
  const key = await storeObject(area,bytes,"image/webp");
  const table = area === "purchase" ? purchaseImages : oemPhotos;
  const db = getDb();
  let saved = false;
  try {
    const [result] = await db.update(table).set({thumbnailKey:key})
      .where(and(eq(table.id,id),isNull(table.thumbnailKey))).returning({id:table.id});
    saved = !!result;
    if (saved) return key;
    const [existing] = await db.select({key:table.thumbnailKey}).from(table).where(eq(table.id,id));
    if (!existing?.key) throw new AppError(404,"IMAGE_NOT_FOUND","삭제된 사진입니다.");
    return existing.key;
  } finally {
    if (!saved) await cleanupObject(key);
  }
}

function ensureKey(area: Area, id: string, image: Image) {
  if (image.thumbnailKey) return Promise.resolve(image.thumbnailKey);
  const tag = area + "/" + id;
  const current = inFlight.get(tag);
  if (current) return current;
  if (inFlight.size >= 100) throw new AppError(503,"THUMBNAIL_BUSY","잠시 후 다시 시도하세요.");
  const job = queue.then(()=>generate(area,id,image)).finally(()=>inFlight.delete(tag));
  queue = job.then(()=>undefined,()=>undefined);
  inFlight.set(tag,job);
  return job;
}

// Caller must check visibility before evaluating conditional requests.
export async function thumbnail(req: Request, area: Area, id: string, image: Image) {
  const etag = '"thumb-v1-' + area + '-' + id + '"';
  const headers = { "Cache-Control":"private, no-cache", "ETag":etag,
    "Content-Type":"image/webp", "X-Content-Type-Options":"nosniff" };
  if (image.thumbnailKey && req.headers.get("if-none-match") === etag)
    return new Response(null,{status:304,headers});
  const key = await ensureKey(area,id,image);
  const url = await signedFileUrl(key);
  if (url) {
    const res = await fetch(url,{signal:AbortSignal.timeout(15000)});
    if (!res.ok) throw new AppError(503,"STORAGE_UNAVAILABLE","미리보기를 불러올 수 없습니다.");
    return new Response(res.body,{headers});
  }
  return new Response(new Uint8Array(await readObject({objectKey:key,contentBase64:null})),{headers});
}
