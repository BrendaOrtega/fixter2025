import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Base en memoria: lo justo de Prisma que usa Geek Studio, con sus índices únicos.
const { rows, sentMail, fake } = vi.hoisted(() => ({
  rows: [] as any[],
  sentMail: [] as { to: string; subject: string; htmlBody: string }[],
  fake: {
    subs: new Map<string, any>(),
    updates: [] as any[],
    replies: new Map<string, () => any>(),
    checkouts: [] as any[],
    portals: [] as any[],
    coupons: new Map<string, any>(),
    decline: false,
    previewAmount: null as number | null,
    mailFails: null as Error | null,
    blacklist: [] as string[],
    onSale: false,
  },
}));

vi.mock("~/.server/db", () => {
  const match = (row: any, where: any) =>
    Object.entries(where).every(([k, v]: any) => (v && typeof v === "object" && "in" in v ? v.in.includes(row[k]) : row[k] === v));
  const recLicense = {
    findUnique: async ({ where }: any) => ({ ...rows.find((r) => match(r, where)) }).id ? { ...rows.find((r) => match(r, where)) } : null,
    findMany: async ({ where }: any) => rows.filter((r) => match(r, where)).map((r) => ({ ...r })),
    create: async ({ data }: any) => {
      if (rows.some((r) => r.stripeSubscriptionId === data.stripeSubscriptionId || r.key === data.key))
        throw Object.assign(new Error("unique"), { code: "P2002" });
      const row = { id: `l${rows.length + 1}`, lastSeenAt: null, keyEmailed: false, noticedPeriod: "", offeredMonth: 0, annualTries: 0, ...data };
      rows.push(row);
      return { ...row };
    },
    update: async ({ where, data }: any) => ({ ...Object.assign(rows.find((r) => match(r, where)), data) }),
    updateMany: async ({ where, data }: any) => {
      const hit = rows.filter((r) => match(r, where));
      hit.forEach((r) => Object.assign(r, data));
      return { count: hit.length };
    },
  };
  const newsletters: any[] = [];
  return {
    db: {
      recLicense,
      newsletter: {
        findFirst: async ({ where }: any) => newsletters.find((n) => n.title === where.title) ?? null,
        create: async ({ data }: any) => (newsletters.push({ id: `n${newsletters.length}`, ...data }), newsletters.at(-1)),
        update: async () => ({}),
      },
      emailBlacklist: { findMany: async () => fake.blacklist.map((email) => ({ email })) },
    },
  };
});

vi.mock("~/.server/page-visit.server", () => ({ recordPageVisit: () => {} }));
vi.mock("~/.server/config/settings.server", () => ({ getSetting: async () => fake.onSale }));
vi.mock("~/.server/services/geekstudio-testers.server", () => ({
  isTesterCode: async (c: string) => c.replace(/-/g, "") === "GEEKABC123DEF456",
}));
vi.mock("~/.server/tigrs", () => ({ getReadURL: async (key: string) => `https://files.test/${key}` }));

vi.mock("~/utils/sesTransport", async (original) => ({
  ...(await original<object>()),
  sendSesEmailDirect: async (m: any) => {
    if (fake.mailFails && m.to !== "bien@x.mx") throw fake.mailFails;
    expect(m.track?.newsletterId).toBeTruthy(); // siempre con rastreo
    sentMail.push(m);
    return { MessageId: "m1" };
  },
}));

vi.mock("stripe", () => ({
  default: class {
    webhooks = { constructEvent: (payload: string) => JSON.parse(payload) };
    subscriptions = {
      retrieve: async (id: string) => structuredClone(fake.subs.get(id)),
      update: async (id: string, params: any, { idempotencyKey }: any) => {
        // Como Stripe: la misma llave repite la primera respuesta, también la de un rechazo.
        const saved = fake.replies.get(idempotencyKey);
        if (saved) return saved();
        if (fake.decline) {
          const reply = () => {
            throw Object.assign(new Error("declined"), { statusCode: 402 });
          };
          fake.replies.set(idempotencyKey, reply);
          return reply();
        }
        fake.updates.push(params);
        const sub = fake.subs.get(id);
        const price = params.items[0].price_data;
        sub.items.data[0].price = { product: price.product, unit_amount: price.unit_amount, recurring: price.recurring };
        sub.current_period_end = Date.parse("2028-01-10T18:00:00Z") / 1000;
        fake.replies.set(idempotencyKey, () => sub);
        return sub;
      },
    };
    coupons = {
      create: async (c: any) => {
        if (fake.coupons.has(c.id)) throw Object.assign(new Error("exists"), { code: "resource_already_exists" });
        fake.coupons.set(c.id, c);
      },
    };
    invoices = {
      createPreview: async (p: any) => ({
        amount_due:
          fake.previewAmount ?? p.subscription_details.items[0].price_data.unit_amount - fake.coupons.get(p.discounts[0].coupon).amount_off,
      }),
    };
    checkout = {
      sessions: {
        create: async (p: any) => (fake.checkouts.push(p), { url: "https://checkout.stripe.test/x" }),
        retrieve: async () => ({ metadata: { type: "geekstudio" }, subscription: "sub_1" }),
      },
    };
    billingPortal = { sessions: { create: async (p: any) => (fake.portals.push(p), { url: "https://portal.stripe.test/x" }) } };
  },
}));

import { MemoryRouter } from "react-router";
import { GeekStudioHomeHero } from "~/components/geekstudio/GeekStudioBlocks";
import * as geekstudio from "~/.server/services/geekstudio.server";
import { addMonths, billingMonth, GEEKSTUDIO_VERSION, isGeekStudioActive, needsOfferEmail, needsRenewalNotice, openOffer } from "~/lib/geekstudio";
import { action as licenseApi } from "~/routes/api/geekstudio.license";
import { action as buy, loader as landing } from "~/routes/geekstudio";
import { loader as account } from "~/routes/geekstudio.cuenta";
import { loader as download } from "~/routes/geekstudio.descargar";
import { loader as thanks } from "~/routes/geekstudio.gracias";
import { action as acceptOffer, loader as showOffer } from "~/routes/geekstudio.oferta";
import { action as webhook } from "~/routes/stripeWebhook";

const keyMails = () => sentMail.filter((m) => m.subject === "Tu clave de Geek Studio");
const saleNotices = () => sentMail.filter((m) => m.subject.startsWith("Venta de Geek Studio"));

const DAY = 24 * 60 * 60 * 1000;
const at = (iso: string) => new Date(`${iso}T18:00:00Z`);
const unix = (d: Date) => d.getTime() / 1000;

function stripeSub(extra: any = {}) {
  const sub = {
    id: "sub_1",
    status: "active",
    metadata: { type: "geekstudio" },
    start_date: unix(at("2027-01-10")),
    current_period_end: unix(at("2027-02-10")),
    cancel_at_period_end: false,
    cancel_at: null,
    customer: { id: "cus_1", email: "ana@x.mx" },
    items: { data: [{ id: "si_1", price: { product: "prod_1", recurring: { interval: "month" } } }] },
    ...extra,
  };
  fake.subs.set(sub.id, sub);
  return sub;
}

const event = (type: string, object: any) =>
  webhook({ request: new Request("https://x.mx/stripe/webhook", { method: "POST", body: JSON.stringify({ type, data: { object } }) }) } as any);
const checkoutDone = { id: "cs_1", metadata: { type: "geekstudio" }, subscription: "sub_1", customer_details: { email: "ana@x.mx" } };
const post = (url: string, form: Record<string, string>) =>
  ({ request: new Request(url, { method: "POST", body: new URLSearchParams(form) }) }) as any;
const get = (url: string) => ({ request: new Request(url) }) as any;

beforeEach(() => {
  rows.length = 0;
  sentMail.length = 0;
  fake.subs.clear();
  fake.replies.clear();
  fake.coupons.clear();
  fake.updates.length = fake.checkouts.length = fake.portals.length = 0;
  Object.assign(fake, { decline: false, previewAmount: null, mailFails: null, blacklist: [], onSale: false });
  vi.unstubAllEnvs();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(at("2027-01-11"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("fechas", () => {
  const lic = (extra: any = {}) => ({
    plan: "month", status: "active", startedAt: at("2027-01-10"), periodEnd: at("2027-02-10"),
    cancelAtPeriodEnd: false, lastSeenAt: null, noticedPeriod: "", offeredMonth: 0, ...extra,
  });
  it("suma meses como Stripe en los fines de mes", () => {
    expect(addMonths(at("2027-01-31"), 1)).toEqual(at("2027-02-28"));
    expect(addMonths(at("2027-01-31"), 2)).toEqual(at("2027-03-31"));
    expect(addMonths(at("2028-02-29"), 12)).toEqual(at("2029-02-28"));
    expect(addMonths(at("2027-11-15"), 3)).toEqual(at("2028-02-15"));
  });
  it("cuenta el mes de cobro desde 1 y cambia justo en el corte", () => {
    const start = at("2027-01-10");
    expect(billingMonth(start, start)).toBe(1);
    expect(billingMonth(start, new Date(at("2027-02-10").getTime() - 1))).toBe(1);
    expect(billingMonth(start, at("2027-02-10"))).toBe(2);
  });
  it("la oferta abre sólo en los meses 1, 6, 12 y 18", () => {
    const start = at("2027-01-10");
    const open = Array.from({ length: 19 }, (_, i) => i + 1).filter((m) => {
      const now = new Date(addMonths(start, m - 1).getTime() + DAY);
      return openOffer(lic({ periodEnd: addMonths(start, m) }), now);
    });
    expect(open).toEqual([1, 6, 12, 18]);
  });
  it("sin oferta para anual, cobro atrasado, cancelado o por terminar", () => {
    const now = at("2027-01-12");
    for (const x of [{ plan: "year" }, { status: "past_due" }, { status: "canceled" }, { cancelAtPeriodEnd: true }])
      expect(openOffer(lic(x), now)).toBeNull();
  });
  it("activa con 3 días de margen", () => {
    expect(isGeekStudioActive(lic(), at("2027-02-12"))).toBe(true);
    expect(isGeekStudioActive(lic({ status: "past_due" }), at("2027-02-12"))).toBe(true);
    expect(isGeekStudioActive(lic(), at("2027-02-13"))).toBe(false);
    expect(isGeekStudioActive(lic({ status: "canceled" }), at("2027-01-12"))).toBe(false);
  });
  it("avisa con 7 a 8 días, no antes, ni a quien ya canceló", () => {
    expect(needsRenewalNotice(lic(), at("2027-02-01"))).toBe(false);
    expect(needsRenewalNotice(lic(), at("2027-02-02"))).toBe(true);
    expect(needsRenewalNotice(lic({ cancelAtPeriodEnd: true }), at("2027-02-03"))).toBe(false);
    expect(needsRenewalNotice(lic({ noticedPeriod: at("2027-02-10").toISOString() }), at("2027-02-03"))).toBe(false);
  });
  it("en el mes 6 sólo escribe a quien usó la app en 30 días", () => {
    const m6 = { periodEnd: at("2027-07-10"), offeredMonth: 1 };
    const now = at("2027-06-12");
    expect(needsOfferEmail(lic(m6), now)).toBe(false);
    expect(needsOfferEmail(lic({ ...m6, lastSeenAt: at("2027-05-01") }), now)).toBe(false);
    expect(needsOfferEmail(lic({ ...m6, lastSeenAt: at("2027-06-01") }), now)).toBe(true);
  });
});

describe("webhook", () => {
  it("eventos repetidos dejan una licencia y un correo con la clave", async () => {
    const sub = stripeSub();
    await event("checkout.session.completed", checkoutDone);
    await event("checkout.session.completed", checkoutDone);
    await event("customer.subscription.updated", sub);
    expect(rows).toHaveLength(1);
    expect(rows[0].key).toMatch(/^GEEK(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
    expect(rows[0]).toMatchObject({ email: "ana@x.mx", plan: "month", status: "active", periodEnd: at("2027-02-10") });
    expect(keyMails()).toHaveLength(1);
    expect(keyMails()[0].htmlBody).toContain(rows[0].key);
    expect(keyMails()[0].htmlBody).toContain("/geekstudio/descargar");
    expect(saleNotices().map((m) => m.subject)).toEqual(["Venta de Geek Studio: plan mensual, $99 MXN"]);
    expect(saleNotices()[0].htmlBody).not.toContain(rows[0].key);
  });
  it("webhook y página de gracias a la vez: una licencia y un correo", async () => {
    const sub = stripeSub();
    await Promise.all([
      event("checkout.session.completed", checkoutDone),
      event("customer.subscription.created", sub),
      thanks(get("https://x.mx/geekstudio/gracias?session_id=cs_1")),
    ]);
    expect(rows).toHaveLength(1);
    expect(keyMails()).toHaveLength(1);
    expect(saleNotices()).toHaveLength(1);
  });
  it("un evento viejo que llega tarde no revive lo cancelado", async () => {
    const old = structuredClone(stripeSub());
    await event("customer.subscription.created", old);
    stripeSub({ status: "canceled" });
    await event("customer.subscription.deleted", { ...old, status: "canceled" });
    await event("customer.subscription.updated", old);
    expect(rows[0].status).toBe("canceled");
  });
  it("cancelar al final del periodo conserva el acceso hasta la fecha", async () => {
    stripeSub({ cancel_at_period_end: true });
    await event("customer.subscription.updated", fake.subs.get("sub_1"));
    expect(rows[0]).toMatchObject({ status: "active", cancelAtPeriodEnd: true });
  });
  it("una compra sin pagar no da clave", async () => {
    await event("customer.subscription.created", stripeSub({ status: "incomplete" }));
    expect(rows).toHaveLength(0);
  });
  it("renovación rechazada queda en past_due", async () => {
    await event("checkout.session.completed", (stripeSub(), checkoutDone));
    await event("customer.subscription.updated", stripeSub({ status: "past_due" }));
    expect(rows[0].status).toBe("past_due");
  });
  it("si el correo de la clave falla, la licencia existe y el job lo reintenta", async () => {
    fake.mailFails = new Error("SES caído");
    stripeSub();
    await event("checkout.session.completed", checkoutDone);
    expect(rows[0].keyEmailed).toBe(false);
    expect(saleNotices()).toHaveLength(0);
    fake.mailFails = null;
    await geekstudio.sendGeekStudioEmails();
    expect(sentMail.filter((m) => m.subject === "Tu clave de Geek Studio")).toHaveLength(1);
  });
});

describe("compra", () => {
  const url = "https://x.mx/geekstudio";
  it("apagada, el servidor rechaza el cobro", async () => {
    const r: any = await buy(post(url, { plan: "month", accept: "on" }));
    expect(r.init.status).toBe(403);
    expect(fake.checkouts).toHaveLength(0);
  });
  it("exige plan válido y autorización", async () => {
    fake.onSale = true;
    expect(((await buy(post(url, { plan: "week", accept: "on" }))) as any).init.status).toBe(400);
    expect(((await buy(post(url, { plan: "year" }))) as any).init.status).toBe(400);
    expect(fake.checkouts).toHaveLength(0);
  });
  it("prendida, abre Stripe con el precio y la metadata en los dos lados", async () => {
    fake.onSale = true;
    const r: any = await buy(post(url, { plan: "year", accept: "on" })).catch((e) => e);
    expect(r.headers.get("location")).toBe("https://checkout.stripe.test/x");
    const [c] = fake.checkouts;
    expect(c.line_items[0].price_data).toMatchObject({ currency: "mxn", unit_amount: 99900, recurring: { interval: "year" } });
    expect(c.metadata.type).toBe("geekstudio");
    expect(c.subscription_data.metadata.type).toBe("geekstudio");
  });
});

describe("página y descarga", () => {
  const visit = () => landing({ request: new Request("https://www.fixtergeek.com/geekstudio") } as any);
  const go = () => download().catch((e: Response) => e.headers.get("location"));
  it("apagada no ofrece la descarga; prendida entrega la versión a la venta", async () => {
    expect(((await visit()) as any).data).toMatchObject({ onSale: false, download: null });
    expect(await go()).toBe("/geekstudio");
    fake.onSale = true;
    expect(((await visit()) as any).data).toMatchObject({ onSale: true, download: "https://www.fixtergeek.com/geekstudio/descargar" });
    expect(await go()).toBe(`https://files.test/geekstudio/venta/GeekStudio-${GEEKSTUDIO_VERSION}.dmg`);
  });
});

it("el hero de la home sólo ofrece la app con la venta prendida", () => {
  const html = (onSale: boolean) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(GeekStudioHomeHero, { onSale })));
  expect(html(false)).toContain("Muy pronto");
  expect(html(false)).not.toContain("Descárgala");
  expect(html(true)).toContain('href="/geekstudio#precio"');
  expect(html(true)).not.toContain("Muy pronto");
  for (const on of [true, false]) expect(html(on)).not.toContain("testers");
});

describe("API de la app", () => {
  const call = (body: string) =>
    licenseApi({ request: new Request("https://x.mx/api/geekstudio/license", { method: "POST", body }) } as any);
  it("cumple el contrato y guarda lastSeenAt", async () => {
    stripeSub();
    await geekstudio.syncGeekStudioSubscription("sub_1");
    const { key } = rows[0];
    const body = JSON.stringify({ key, version: "1.0.0" });
    const r = await call(body);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      active: true,
      plan: "month",
      until: unix(at("2027-02-10")),
      offer: { amount: 900, url: `https://www.fixtergeek.com/geekstudio/oferta?key=${key}` },
      latest: null,
    });
    expect(rows[0].lastSeenAt).toEqual(at("2027-01-11"));
    fake.onSale = true;
    vi.setSystemTime(at("2027-03-01"));
    expect(await (await call(body)).json()).toMatchObject({ active: false, offer: null, latest: { version: GEEKSTUDIO_VERSION, url: "https://www.fixtergeek.com/geekstudio/descargar" } });
  });
  it("el código de tester activa la app sin crear licencia", async () => {
    const r = await call(JSON.stringify({ key: "GEEK-ABC123-DEF456", version: "1" }));
    expect([r.status, await r.json()]).toEqual([
      200,
      { active: true, plan: "tester", until: unix(at("2027-02-11")), offer: null, latest: null },
    ]);
    expect(rows).toHaveLength(0);
    for (const key of ["GEEK-ABC123-DEF457", "GEEKABC123DEF456"]) expect((await call(JSON.stringify({ key, version: "1" }))).status).toBe(404);
  });
  it("404 si no existe y 400 si el cuerpo está mal", async () => {
    const r = await call(JSON.stringify({ key: "GEEK-0000-0000-0000-0000", version: "1" }));
    expect([r.status, await r.json()]).toEqual([404, { error: "not_found" }]);
    for (const b of ["", "no-json", "null", "[]", "{}", '{"key":1,"version":"1"}', '{"key":"x"}']) expect((await call(b)).status).toBe(400);
  });
});

describe("oferta de $900", () => {
  const url = () => `https://x.mx/geekstudio/oferta?key=${rows[0].key}`;
  beforeEach(async () => {
    stripeSub();
    await geekstudio.syncGeekStudioSubscription("sub_1");
    sentMail.length = 0;
  });
  it("el GET muestra monto y renovación sin cobrar", async () => {
    const r: any = await showOffer(get(url()));
    expect(r.data).toMatchObject({ view: "offer", renewsOn: "11 de enero de 2028", endsAt: "10 de febrero de 2027" });
    expect(fake.updates).toHaveLength(0);
  });
  it("cobra $900 hoy, deja $999 anual y protege el mensual", async () => {
    const r: any = await acceptOffer(post(url(), { accept: "on" }));
    expect(r.data.ok).toBe(true);
    expect(fake.updates[0]).toMatchObject({
      items: [{ id: "si_1", price_data: { product: "prod_1", unit_amount: 99900, recurring: { interval: "year" } } }],
      proration_behavior: "none",
      billing_cycle_anchor: "now",
      payment_behavior: "error_if_incomplete",
    });
    expect([...fake.coupons.values()][0]).toMatchObject({ amount_off: 9900, duration: "once", currency: "mxn" });
    expect(rows[0].plan).toBe("year");
  });
  it("doble clic cobra una vez", async () => {
    const rs: any[] = await Promise.all([acceptOffer(post(url(), { accept: "on" })), acceptOffer(post(url(), { accept: "on" }))]);
    rs.push(await acceptOffer(post(url(), { accept: "on" })));
    expect(rs.every((r) => r.data.ok)).toBe(true);
    expect(fake.updates).toHaveLength(1);
  });
  it("tarjeta rechazada: sigue mensual y puede reintentar con otra", async () => {
    fake.decline = true;
    const r: any = await acceptOffer(post(url(), { accept: "on" }));
    expect(r.data.error).toContain("Tu plan mensual sigue igual");
    expect(rows[0]).toMatchObject({ plan: "month", status: "active" });
    fake.decline = false;
    expect(((await acceptOffer(post(url(), { accept: "on" }))) as any).data.ok).toBe(true);
    expect(fake.updates).toHaveLength(1);
  });
  it("no cobra si Stripe calcula otro monto, falta la casilla o la ventana cerró", async () => {
    fake.previewAmount = 85000;
    expect(((await acceptOffer(post(url(), { accept: "on" }))) as any).data.ok).toBe(false);
    fake.previewAmount = null;
    expect(((await acceptOffer(post(url(), {}))) as any).init.status).toBe(400);
    fake.subs.get("sub_1").current_period_end = unix(at("2027-03-10"));
    vi.setSystemTime(at("2027-02-15"));
    expect(((await acceptOffer(post(url(), { accept: "on" }))) as any).data.ok).toBe(false);
    expect(fake.updates).toHaveLength(0);
  });
});

describe("cuenta", () => {
  it("abre el portal con la clave y explica la inválida", async () => {
    stripeSub();
    await geekstudio.syncGeekStudioSubscription("sub_1");
    const r: any = await account(get(`https://x.mx/geekstudio/cuenta?key=${rows[0].key.toLowerCase()}`)).catch((e) => e);
    expect(r.headers.get("location")).toBe("https://portal.stripe.test/x");
    expect(fake.portals[0].customer).toBe("cus_1");
    const bad: any = await account(get("https://x.mx/geekstudio/cuenta?key=nada"));
    expect([bad.init.status, bad.data.tried]).toEqual([404, true]);
  });
});

describe("correos diarios", () => {
  const offers = () => sentMail.filter((m) => m.subject.startsWith("Paga $900"));
  const notices = () => sentMail.filter((m) => m.subject.includes("se renueva el"));
  /** Corre el job cada día y mueve el periodo como lo haría Stripe. */
  async function run(from: string, to: string, usesApp = true) {
    for (let d = at(from); d <= at(to); d = new Date(d.getTime() + DAY)) {
      const row = rows[0];
      if (row.plan === "month") row.periodEnd = addMonths(row.startedAt, billingMonth(row.startedAt, d));
      if (usesApp) row.lastSeenAt = d;
      await geekstudio.sendGeekStudioEmails(d);
      await geekstudio.sendGeekStudioEmails(d); // corrida repetida
    }
  }
  beforeEach(async () => {
    stripeSub();
    await geekstudio.syncGeekStudioSubscription("sub_1");
    sentMail.length = 0;
  });
  it("un año de mensual: 3 ofertas (meses 1, 6 y 12) y un aviso por renovación", async () => {
    await run("2027-01-11", "2028-01-09");
    expect(offers()).toHaveLength(3);
    expect(notices()).toHaveLength(12);
    expect(notices()[0].subject).toBe("Tu plan de Geek Studio se renueva el 10 de febrero de 2027 por $99 MXN");
    expect(notices()[0].htmlBody).toContain(`/geekstudio/cuenta?key=${rows[0].key}`);
  });
  it("sin usar la app sólo recibe la oferta del primer mes", async () => {
    await run("2027-01-11", "2027-07-09", false);
    expect(offers()).toHaveLength(1);
  });
  it("anual: aviso por $999 y ninguna oferta", async () => {
    Object.assign(rows[0], { plan: "year", periodEnd: at("2028-01-10") });
    await run("2027-12-20", "2028-01-09");
    expect(notices().map((m) => m.subject)).toEqual(["Tu plan de Geek Studio se renueva el 10 de enero de 2028 por $999 MXN"]);
    expect(offers()).toHaveLength(0);
  });
  it("la baja quita la oferta y conserva el aviso de cobro", async () => {
    fake.blacklist = ["ANA@x.mx"];
    await run("2027-01-11", "2027-02-09");
    expect(offers()).toHaveLength(0);
    expect(notices()).toHaveLength(1);
  });
  it("la falla de una persona no detiene a las demás y se reintenta", async () => {
    rows.push({ ...rows[0], id: "l2", key: "GEEK-2222-2222-2222-2222", email: "bien@x.mx", stripeSubscriptionId: "sub_2" });
    fake.mailFails = new Error("SES caído");
    await geekstudio.sendGeekStudioEmails(at("2027-01-12"));
    expect(offers().map((m) => m.to)).toEqual(["bien@x.mx"]);
    fake.mailFails = null;
    await geekstudio.sendGeekStudioEmails(at("2027-01-13"));
    expect(offers().map((m) => m.to)).toEqual(["bien@x.mx", "ana@x.mx"]);
  });
});
