import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  pgSequence,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { accounts, factories, users } from "./schema";
import { purchaseOrders } from "./purchase-schema";

export const orderCodeSequence = pgSequence("order_code_seq");

const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const account = () =>
  uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" });
export const oemProducts = pgTable(
  "oem_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    accountId: account(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    factoryId: uuid("factory_id").references(() => factories.id),
    origin: text("origin").notNull().default("manual"),
    unitPrice: numeric("unit_price", { precision: 18, scale: 2 }),
    moq: integer("moq"),
    moqUnit: text("moq_unit").notNull().default("pcs"),
    avgLeadDays: integer("avg_lead_days"),
    quality: text("quality"),
    qualityMemo: text("quality_memo"),
    visible: boolean("visible").default(false).notNull(),
    createdAt: created(),
  },
  (t) => [index("oem_customer").on(t.accountId)],
);
export const oemPhotos = pgTable("oem_photos", {
  thumbnailKey: text("thumbnail_key"),
  id: uuid("id").defaultRandom().primaryKey(),
  productId: uuid("product_id")
    .notNull()
    .references(() => oemProducts.id, { onDelete: "cascade" }),
  objectKey: text("object_key").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  createdAt: created(),
}, t => [index("oem_photo_product_idx").on(t.productId, t.createdAt)]);
export const workOrders = pgTable(
  "work_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    oemProductId: uuid("oem_product_id").references(() => oemProducts.id),
    purchaseId: uuid("purchase_id")
      .unique()
      .references(() => purchaseOrders.id, { onDelete: "cascade" }),
    accountId: account(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    orderCode: text("order_code").unique().notNull(),
    kind: text("kind", { enum: ["production", "purchase", "logistics"] }).notNull(),
    productName: text("product_name").notNull(),

    stage: text("stage").notNull(),
    status: text("status").notNull(),
    shipDate: date("ship_date"),
    qcRequested: boolean("qc_requested").default(false).notNull(),
    managerId: uuid("manager_id").references(() => users.id),
    assistantId: uuid("assistant_id").references(() => users.id),
    factoryId: uuid("factory_id").references(() => factories.id),
    quoteCny: numeric("quote_cny", { precision: 18, scale: 2 }),
    requestKey: uuid("request_key").notNull(),
    requestHash: text("request_hash").notNull(),
    version: integer("version").notNull().default(0),
    createdAt: created(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("work_request").on(t.accountId, t.kind, t.requestKey),
    index("work_status_created_idx").on(t.status, t.createdAt, t.id),
    index("work_oem_created_idx").on(t.oemProductId, t.createdAt),
    index("work_factory_created_idx").on(t.factoryId, t.createdAt, t.id),
    index("work_customer").on(t.accountId, t.createdAt),
  ],
);
const detailFields = () => ({
  orderId: uuid("order_id")
    .primaryKey()
    .references(() => workOrders.id, { onDelete: "cascade" }),
  destination: text("destination").notNull(),
  shipping: text("shipping").notNull(),
  memo: text("memo"),
  internalCode: text("internal_code"),
  factory: text("factory"),
  inspection: text("inspection"),
});
type Quantities = { color: string; size: string; qty: number }[];
export const productionOrders = pgTable("production_orders", {
  ...detailFields(),
  category: text("category").notNull(),
  dueDate: date("due_date").notNull(),
  process: text("process").notNull(),
  requestedOemId: uuid("requested_oem_id"),
  quantities: jsonb("quantities").$type<Quantities>().notNull(),
});
export const logisticsOrders = pgTable("logistics_orders", {
  ...detailFields(),
  supplier: text("supplier"),
  category: text("category"),
  process: text("process"),
  trackingNumber: text("tracking_number"),
  boxes: integer("boxes"),
  weightKg: doublePrecision("weight_kg"),
  cbm: doublePrecision("cbm"),
  dueDate: date("due_date"),
  quantities: jsonb("quantities").$type<Quantities>(),
});

export const orderEvents = pgTable(
  "order_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => workOrders.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    action: text("action").notNull(),
    priorDueDate: date("prior_due_date"),
    stage: text("stage").notNull(),
    status: text("status").notNull(),
    shipDate: date("ship_date"),
    qcRequested: boolean("qc_requested").default(false).notNull(),
    message: text("message"),
    version: integer("version").notNull(),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("order_event_version").on(t.orderId, t.version),
    index("order_event_time").on(t.createdAt, t.id),
  ],
);
export const orderFiles = pgTable("order_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .notNull()
    .references(() => workOrders.id, { onDelete: "cascade" }),
  uploadedBy: text("uploaded_by").notNull().default("CUSTOMER"),
  category: text("category").notNull().default("REQUEST"),
  visible: boolean("visible").notNull().default(false),
  current: boolean("current").notNull().default(true),
  replacesId: uuid("replaces_id"),
  revision: integer("revision").notNull().default(1),
  objectKey: text("object_key").notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  createdAt: created(),
}, t => [index("order_file_order_idx").on(t.orderId, t.createdAt)]);

export const orderManagement = pgTable("order_management", {
  orderId: uuid("order_id").primaryKey().references(() => workOrders.id, {onDelete:"cascade"}),
  revision: integer("revision").notNull(),
  data: jsonb("data").notNull(),
});
