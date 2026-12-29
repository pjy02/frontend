// biome-ignore-all lint/style/noDoneCallback: node:test passes a TestContext used for browser cleanup.
import assert from "node:assert/strict";
import { access } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const origin = "http://fixture.test";
const root = fileURLToPath(new URL("../", import.meta.url));
const plan = {
  id: 1,
  name: "Smoke Plan",
  show: true,
  sell: true,
  price: 1000,
  unit_time: "Month",
  unit_time_value: 1,
  description: "{}",
};
const otherPlan = { ...plan, id: 2, name: "Second Plan" };
const ip = "2001:db8::42";
const firstServer = {
  id: 1,
  name: "Other server",
  address: "192.0.2.2",
  status: { status: "offline", online: [] },
  protocols: [{ type: "vless", enable: true, port: 443 }],
};
const secondServer = {
  ...firstServer,
  id: 2,
  name: "HK-isvoro",
  address: ip,
  status: undefined,
};
const node = {
  id: 1,
  name: "Other node",
  address: firstServer.address,
  port: 443,
  protocol: "vless",
  server_id: 1,
  tags: [],
  enabled: true,
  sort: 10,
};
const nodes = [
  node,
  {
    ...node,
    id: 2,
    name: "HK-isvoro node",
    address: ip,
    server_id: 2,
    sort: 30,
  },
  {
    ...node,
    id: 3,
    name: "Domain node",
    address: "edge.example.com",
    sort: 50,
  },
];
const payment = { id: 5, name: "Fixture pay", platform: "fixture" };
const site = {
  site: { site_name: "Acceptance" },
  auth: {
    email: {
      enable: true,
      enable_domain_suffix: true,
      domain_suffix_list: "example.com",
    },
  },
};
const user = { id: 1, email: "fixture@example.com", username: "Fixture" };
const adminAccount = {
  ...user,
  enable: true,
  auth_methods: [{ auth_type: "email", auth_identifier: user.email }],
};
const assignedSubscription = {
  id: 42,
  subscribe_id: plan.id,
  subscribe: plan,
  status: 1,
  traffic: 1024 ** 3,
  upload: 0,
  download: 0,
  expire_time: 0,
  token: "fixture-subscription",
};
const mime = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
};

let browser;

before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.PPANEL_SMOKE_BROWSER,
  });
});
after(async () => browser?.close());

async function fixture(t, app, api, device = {}) {
  const context = await browser.newContext({
    locale: "en-US",
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
    ...device,
  });
  t.after(() => context.close());
  if (app === "admin") {
    await context.addCookies([
      { name: "Authorization", value: "fixture-only", url: origin },
    ]);
  }
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  await page.addInitScript(() => {
    localStorage.setItem("language", "en-US");
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value) => sessionStorage.setItem("copied", value),
      },
    });
  });

  const dist = resolve(root, "apps", app, "dist");
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname === "js.stripe.com") {
      return route.fulfill({
        contentType: "text/javascript",
        body: "window.Stripe = function() {};",
      });
    }
    if (url.origin !== origin) return route.abort();
    const path = url.pathname.replace(/^\/api(?=\/v1)/, "");
    if (path.startsWith("/v1/")) {
      const result = await api(path, req, url.searchParams);
      if (result?.status) return route.fulfill(result);
      const standard = path.endsWith("/site/config")
        ? app === "admin"
          ? { site: site.site }
          : site
        : path.endsWith("/user/current") || path.endsWith("/user/info")
          ? user
          : { list: [], total: 0 };
      return route.fulfill({
        json: { code: 200, data: result?.data ?? standard },
      });
    }

    const file = resolve(dist, `.${path === "/" ? "/index.html" : path}`);
    if (!file.startsWith(dist + sep)) return route.abort();
    try {
      await access(file);
      return route.fulfill({ path: file, contentType: mime[extname(file)] });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  return page;
}

const unavailable = { status: 503, json: { code: 500 } };

test("guest checkout validates the quote and restores its credential after reload", async (t) => {
  const requests = [];
  let rejectQuote = false;
  let paid = false;
  const page = await fixture(t, "user", (path, request, search) => {
    if (path.endsWith("/portal/subscribe"))
      return { data: { list: [plan, otherPlan] } };
    if (path.endsWith("/portal/payment-method"))
      return { data: { list: [payment] } };
    if (path.endsWith("/portal/pre")) {
      const body = request.postDataJSON();
      requests.push({ step: "quote", body });
      if (rejectQuote && body.coupon === "FIXTURE") return unavailable;
      return { data: { amount: body.subscribe_id * 1000 } };
    }
    if (path.endsWith("/portal/purchase")) {
      return {
        data: { order_no: "fixture-order", checkout_token: "fixture-checkout" },
      };
    }
    if (path.endsWith("/portal/order/status")) {
      requests.push({ step: "status", token: search.get("checkout_token") });
      return {
        data: {
          status: paid ? 5 : 1,
          created_at: Date.now(),
          order_no: "fixture-order",
          payment,
          subscribe: otherPlan,
          quantity: 1,
          amount: 2000,
          token: paid ? "fixture-session" : undefined,
        },
      };
    }
    if (path.endsWith("/portal/order/checkout")) {
      requests.push({
        step: "checkout",
        token: request.postDataJSON().checkout_token,
      });
      return {
        data: { type: "qr", checkout_url: "https://checkout.example.test" },
      };
    }
  });

  await page.goto(`${origin}/#/purchasing?id=1`);
  await page
    .getByPlaceholder("Email", { exact: true })
    .fill("buyer@example.com");
  await page.locator('input[type="password"]').fill("fixture-only-password");
  await page.evaluate(() => {
    location.hash = "/purchasing?id=2";
  });
  await page.getByRole("heading", { name: "Second Plan" }).waitFor();
  rejectQuote = true;
  await page.getByPlaceholder("Enter Coupon").fill("FIXTURE");
  await page.getByText("Could not confirm the current price.").waitFor();
  const buy = page.getByRole("button", { name: "Buy Now" });
  assert.equal(await buy.isDisabled(), true);
  const quote = requests.findLast(({ step }) => step === "quote").body;
  assert.deepEqual(quote, {
    subscribe_id: 2,
    quantity: 1,
    payment: payment.id,
    coupon: "FIXTURE",
  });

  rejectQuote = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await buy.click();
  await page.getByText("Scan to Pay").waitFor();
  await page.reload();
  await page.getByText("Scan to Pay").waitFor();
  for (const step of ["status", "checkout"]) {
    const recorded = requests.filter((entry) => entry.step === step);
    assert.ok(recorded.length >= 2);
    assert.ok(recorded.every(({ token }) => token === "fixture-checkout"));
  }
  assert.ok(!page.url().includes("fixture-checkout"));
  paid = true;
  await page.getByText("Payment Successful").waitFor();
  await page.waitForFunction(() =>
    document.cookie.includes("Authorization=fixture-session")
  );
});

test("switching products starts a new purchase quote without the old coupon", async (t) => {
  const coupon = "FIRST-PLAN-ONLY";
  const quotes = [];
  const page = await fixture(t, "user", (path, request) => {
    if (path.endsWith("/public/subscribe/list")) {
      return {
        data: {
          list: [
            { ...plan, unit_price: 1000 },
            { ...otherPlan, unit_price: 2000 },
          ],
        },
      };
    }
    if (path.endsWith("/portal/payment-method")) {
      return { data: { list: [payment] } };
    }
    if (path.endsWith("/public/order/pre")) {
      const body = request.postDataJSON();
      quotes.push(body);
      if (body.subscribe_id === otherPlan.id && body.coupon === coupon) {
        return unavailable;
      }
      return { data: { amount: body.subscribe_id * 1000 } };
    }
  });
  await page.context().addCookies([
    { name: "Authorization", value: "fixture-only", url: origin },
  ]);
  await page.goto(`${origin}/#/subscribe`);

  const buyPlan = (name) =>
    page
      .locator('[data-slot="card"]')
      .filter({ hasText: name })
      .getByRole("button", { name: "Buy", exact: true });
  const editor = page.getByRole("dialog", { name: "Buy Subscription" });
  const couponField = editor.getByPlaceholder("Enter Coupon Code");
  const confirmedQuote = page.waitForResponse((response) => {
    const request = response.request();
    return (
      request.url().endsWith("/public/order/pre") &&
      request.postDataJSON().coupon === coupon
    );
  });
  await buyPlan(plan.name).click();
  await couponField.fill(coupon);
  await confirmedQuote;
  await page.keyboard.press("Escape");
  await editor.waitFor({ state: "hidden" });

  await buyPlan(otherPlan.name).click();
  await editor
    .getByRole("button", { name: "Buy Now", exact: true })
    .and(editor.locator("button:enabled"))
    .waitFor();
  assert.equal(await couponField.inputValue(), "");
  const newQuotes = quotes.filter(
    ({ subscribe_id }) => subscribe_id === otherPlan.id
  );
  assert.ok(newQuotes.length > 0);
  assert.ok(newQuotes.every((quote) => !quote.coupon));
});

test("server reads recover and copying reports which changes were actually saved", async (t) => {
  let failRead = true;
  const writes = [];
  let copied;
  const source = {
    ...secondServer,
    listener_mode: true,
    listener_revision: 1,
    protocols: [{
      ...secondServer.protocols[0],
      listener_id: "d6c98765-a28b-4708-8d40-d86a1c40d916",
      certificate_slot: "vless",
    }],
  };
  const page = await fixture(t, "admin", (path, request, search) => {
    if (path.endsWith("/admin/server/list")) {
      return failRead && search.get("size") === "100"
        ? unavailable
        : { data: { list: [source], total: 1 } };
    }
    if (path.endsWith("/admin/server/node_config")) {
      writes.push("read");
      return {
        data: {
          override: { inherit_dns: false, dns: [{ address: "192.0.2.53" }] },
        },
      };
    }
    if (path.endsWith("/admin/server/create")) {
      writes.push("create");
      copied = request.postDataJSON();
    }
    if (path.endsWith("/admin/server/node_config/update"))
      writes.push("override");
  });
  await page.goto(`${origin}/#/dashboard/servers/2`);
  await page.getByText("Could not load the server").waitFor();
  failRead = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  const serverName = page.getByRole("textbox", { name: "Name", exact: true });
  await serverName.waitFor();
  assert.equal(await serverName.inputValue(), secondServer.name);
  await page.goto(`${origin}/#/dashboard/servers`);
  const serverCard = page.getByRole("button").filter({
    has: page.getByRole("checkbox", { name: `Select ${secondServer.name}` }),
  });
  await serverCard.getByText("Offline", { exact: true }).waitFor();
  await serverCard.getByRole("button", { name: "More actions", exact: true }).click();
  await page.getByRole("menuitem", { name: "Copy", exact: true }).click();
  await page
    .getByText("Server created. Node configuration was not copied.")
    .waitFor();
  assert.deepEqual(writes, ["read", "create"]);
  assert.equal(copied?.listener_mode, true);
  assert.equal(copied?.protocols[0]?.listener_id, "");
  assert.equal(copied?.protocols[0]?.certificate_slot, "");
});

test("site settings only submit the payment return option when the backend exposes it", async (t) => {
  let supportsReturnSetting = false;
  let allowAnyReturn = false;
  const saves = [];
  const page = await fixture(t, "admin", (path, request) => {
    if (!path.endsWith("/admin/system/site_config")) return;
    if (request.method() === "PUT") {
      const saved = request.postDataJSON();
      saves.push(saved);
      if (supportsReturnSetting) allowAnyReturn = saved.payment_return_any_origin;
      return { data: {} };
    }
    return {
      data: {
        site_name: "Fixture site",
        custom_data: {},
        ...(supportsReturnSetting ? { payment_return_any_origin: allowAnyReturn } : {}),
      },
    };
  });
  const settings = page.locator('[data-slot="settings-inline-pane"]');
  const saveSettings = () => Promise.all([
    page.waitForResponse((response) =>
      response.url().endsWith("/admin/system/site_config") &&
      response.request().method() === "PUT"
    ),
    settings.getByRole("button", { name: "Save Settings" }).click(),
  ]);
  const waitForSettings = () => {
    return settings.getByText("Runtime configuration", { exact: true }).waitFor();
  };
  const settingName = "Allow Any Payment Return Origin";
  await page.goto(`${origin}/#/dashboard/system`);
  await waitForSettings();
  assert.equal(await settings.getByRole("switch", { name: settingName }).count(), 0);
  await saveSettings();
  assert.equal(Object.hasOwn(saves[0], "payment_return_any_origin"), false);

  supportsReturnSetting = true;
  await page.reload();
  await waitForSettings();
  const control = settings.getByRole("switch", { name: settingName });
  await control.waitFor();
  assert.equal(await control.getAttribute("aria-checked"), "false");
  await control.click();
  await saveSettings();
  assert.equal(saves[1]?.payment_return_any_origin, true);
});

test("subscription plans can be selected in the mobile filter and subscription editor", async (t) => {
  let reads = 0;
  const writes = [];
  const page = await fixture(
    t,
    "admin",
    (path, request) => {
      if (path.endsWith("/admin/subscribe/list")) {
        if (++reads === 1) return unavailable;
        return { data: { list: [plan, otherPlan], total: 2 } };
      }
      if (path.endsWith("/admin/user/list")) {
        return { data: { list: [adminAccount], total: 1 } };
      }
      if (path.endsWith("/admin/user/detail")) return { data: adminAccount };
      if (path.endsWith("/admin/user/subscribe")) {
        if (request.method() === "PUT") {
          writes.push(request.postDataJSON());
          return { data: {} };
        }
        return { data: { list: [assignedSubscription], total: 1 } };
      }
    },
    { hasTouch: true, isMobile: true, viewport: { width: 375, height: 667 } }
  );

  await page.goto(`${origin}/#/dashboard/user`);
  const planError = page.getByText("Could not load subscription plans.");
  await planError.waitFor();
  assert.equal(reads, 1);
  await page.getByRole("button", { name: "Retry", exact: true }).tap();
  await planError.waitFor({ state: "hidden" });
  assert.equal(reads, 2);
  await page.getByRole("button", { name: "More filters", exact: true }).tap();
  const filters = page.getByRole("dialog", { name: "More filters" });
  await filters.getByRole("combobox").tap();
  const secondPlan = page.getByRole("option", { name: otherPlan.name });
  await Promise.all([
    page.waitForRequest((request) => {
      const url = new URL(request.url());
      return (
        url.pathname.endsWith("/admin/user/list") &&
        url.searchParams.get("subscribe_id") === String(otherPlan.id)
      );
    }),
    secondPlan.tap(),
  ]);
  await filters.getByRole("button", { name: "Done", exact: true }).tap();

  await page.goto(`${origin}/#/dashboard/user/1?tab=subscriptions`);
  await page
    .getByRole("button", { name: "Edit Subscription", exact: true })
    .tap();
  const editor = page.getByRole("dialog", { name: "Edit Subscription" });
  const planPicker = editor.getByRole("combobox");
  assert.equal(await planPicker.innerText(), plan.name);
  await planPicker.tap();
  await secondPlan.tap();
  await secondPlan.waitFor({ state: "hidden" });
  assert.equal(await planPicker.innerText(), otherPlan.name);

  const datePicker = editor.getByRole("button", {
    name: "Permanent",
    exact: true,
  });
  await datePicker.tap();
  assert.equal(await datePicker.getAttribute("aria-expanded"), "true");
  const day = page.getByRole("grid").getByRole("button").first();
  await day.tap();
  await page.keyboard.press("Escape");
  await editor.getByRole("button", { name: "Confirm", exact: true }).tap();
  await editor.waitFor({ state: "hidden" });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].subscribe_id, otherPlan.id);
  assert.equal(writes[0].user_subscribe_id, assignedSubscription.id);
  assert.ok(writes[0].expired_at > 0);
});

test("subscription forms reject a missing plan and recover from failed writes", async (t) => {
  let planReads = 0;
  const writes = { POST: [], PUT: [] };
  const page = await fixture(t, "admin", (path, request) => {
    if (path.endsWith("/admin/subscribe/list")) {
      if (++planReads === 1) return unavailable;
      return { data: { list: [plan, otherPlan], total: 2 } };
    }
    if (path.endsWith("/admin/user/detail")) return { data: adminAccount };
    if (path.endsWith("/admin/user/subscribe")) {
      const method = request.method();
      if (method === "POST" || method === "PUT") {
        writes[method].push(request.postDataJSON());
        return writes[method].length === 1 ? unavailable : { data: {} };
      }
      return { data: { list: [assignedSubscription], total: 1 } };
    }
  });

  await page.goto(`${origin}/#/dashboard/user/1?tab=subscriptions`);
  for (const [title, method] of [
    ["Create Subscription", "POST"],
    ["Edit Subscription", "PUT"],
  ]) {
    await page.getByRole("button", { name: title, exact: true }).click();
    const editor = page.getByRole("dialog", { name: title });
    const confirm = editor.getByRole("button", { name: "Confirm", exact: true });
    const cancel = editor.getByRole("button", { name: "Cancel", exact: true });
    const picker = editor.getByRole("combobox");
    if (method === "POST") {
      await editor.getByText("Could not load subscription plans.").waitFor();
      await confirm.click();
      await editor
        .getByText("Please select a subscription plan.", { exact: true })
        .waitFor();
      assert.equal(writes.POST.length, 0);
      await editor.getByRole("button", { name: "Retry", exact: true }).click();
    }
    await picker.click();
    const option = page.getByRole("option", { name: otherPlan.name });
    await option.click();
    await option.waitFor({ state: "hidden" });
    await confirm.click();
    await editor
      .getByText("Save failed. Your input has been kept; please retry.")
      .waitFor();
    await cancel.and(editor.locator("button:enabled")).waitFor();
    assert.equal(await picker.innerText(), otherPlan.name);
    assert.equal(writes[method].length, 1);
    await confirm.click();
    await editor.waitFor({ state: "hidden" });
    assert.equal(writes[method].length, 2);
    assert.equal(writes[method][1].subscribe_id, otherPlan.id);
    assert.deepEqual(writes[method][1], writes[method][0]);
  }
});

test("node filters share paginated inventory and never expose filtered sorting", async (t) => {
  let reads = 0;
  let failServers = false;
  let created;
  let inventory = nodes.map((entry) => ({ ...entry }));
  const servers = [
    ...Array.from({ length: 12 }, (_, index) => ({
      ...firstServer,
      id: index + 3,
      name: `Server ${index + 3}`,
    })),
    secondServer,
  ];
  const page = await fixture(t, "admin", (path, request, search) => {
    if (path.endsWith("/admin/server/node/list")) {
      reads += 1;
      const row = inventory[Number(search.get("page")) - 1];
      return { data: { list: row ? [row] : [], total: inventory.length } };
    }
    if (path.endsWith("/admin/server/node/sort")) {
      const updated = inventory.map((entry) => ({ ...entry }));
      for (const { id, sort } of request.postDataJSON().sort) {
        if (updated.some((entry) => entry.id !== id && entry.sort === sort)) {
          return { status: 400, json: { code: 400 } };
        }
        const row = updated.find((entry) => entry.id === id);
        if (row) row.sort = sort;
      }
      inventory = updated.sort((a, b) => a.sort - b.sort);
      return { data: {} };
    }
    if (path.endsWith("/admin/server/list")) {
      if (failServers) return unavailable;
      return { data: { list: servers, total: servers.length } };
    }
    if (path.endsWith("/admin/server/node/tags")) return { data: { tags: [] } };
    if (path.endsWith("/admin/server/node/create")) {
      created = request.postDataJSON();
      return { data: { id: 10 } };
    }
  });
  await page.goto(`${origin}/#/dashboard/nodes`);
  const rows = page.getByRole("row");
  await rows.filter({ hasText: "Domain node" }).waitFor();
  assert.equal(reads, 3);
  const handles = page.locator('[aria-roledescription="sortable"]');
  await handles.first().waitFor();
  const first = await handles.nth(0).boundingBox();
  const second = await handles.nth(1).boundingBox();
  assert.ok(first && second);
  const x = first.x + first.width / 2;
  const y = first.y + first.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y, { steps: 4 });
  await page.mouse.move(
    second.x + second.width / 2,
    second.y + second.height / 2,
    {
      steps: 12,
    }
  );
  await page.mouse.up();
  await page.getByText("Sorted successfully").waitFor();
  assert.deepEqual(
    inventory.map(({ id }) => id),
    [2, 1, 3]
  );
  const search = page.getByRole("textbox", { name: "Search", exact: true });
  for (const term of ["HK", "isvoro"]) {
    await search.fill(term);
    await search.press("Enter");
    await rows.filter({ hasText: "Other node" }).waitFor({ state: "hidden" });
    await handles.first().waitFor({ state: "hidden" });
  }
  await search.fill("");
  await search.press("Enter");
  await rows.filter({ hasText: "Domain node" }).waitFor();
  await page
    .getByRole("group", { name: "Address type" })
    .getByRole("button", { name: "IPv6", exact: true })
    .click();
  await rows.filter({ hasText: "Domain node" }).waitFor({ state: "hidden" });
  const ipv6 = rows.filter({ hasText: "HK-isvoro node" });
  await ipv6.getByText(`[${ip}]:443`, { exact: true }).waitFor();
  await ipv6.getByRole("button", { name: "Copy node address" }).click();
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("copied")),
    `[${ip}]:443`
  );
  await handles.first().waitFor({ state: "hidden" });
  assert.equal(reads, 6);

  await page.getByRole("button", { name: "Create Node", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Create Node" });
  failServers = true;
  await form.getByRole("button", { name: "Refresh servers" }).click();
  const retry = form.getByRole("button", { name: "Retry", exact: true });
  await retry.waitFor();
  failServers = false;
  await retry.click();
  await retry.waitFor({ state: "hidden" });
  const serverPicker = form.getByLabel("Server", { exact: true });
  await serverPicker.click();
  const options = page.getByRole("dialog", { name: "Select server…" });
  const list = options.getByRole("list");
  assert.ok(
    await list.evaluate((element) => element.scrollHeight > element.clientHeight)
  );
  await list.hover();
  await page.mouse.wheel(0, 240);
  await page.waitForFunction(
    (id) => document.getElementById(id)?.querySelector("ul")?.scrollTop > 0,
    await serverPicker.getAttribute("aria-controls")
  );
  await options.getByRole("searchbox").fill("isvoro");
  await page.getByRole("button", { name: /HK-isvoro/ }).click();
  const address = form.getByLabel("Address", { exact: true });
  await address.fill("https://edge.example.com:8443/path");
  await form.getByRole("button", { name: "Confirm", exact: true }).click();
  await form
    .getByText(
      "Enter an IPv4 address, IPv6 address or hostname. Use the separate Port field for the port.",
      { exact: true }
    )
    .waitFor();
  assert.equal(created, undefined);
  await address.fill(ip);
  const port = form.getByRole("spinbutton", { name: "Port" });
  assert.equal(await port.inputValue(), "443");
  await port.fill("3083");
  for (const remaining of ["308", "30", "3", ""]) {
    await port.press("Backspace");
    assert.equal(await port.inputValue(), remaining);
  }
  await form.getByRole("button", { name: "Confirm", exact: true }).click();
  await form.getByText("Port must be between 1 and 65535").first().waitFor();
  assert.equal(created, undefined);
  assert.equal(await port.inputValue(), "");
  await port.pressSequentially("2083");
  assert.equal(await port.inputValue(), "2083");
  await form.getByRole("button", { name: "Confirm", exact: true }).click();
  await page.getByRole("button", { name: "Confirm save", exact: true }).click();
  await form.waitFor({ state: "hidden" });
  assert.equal(created?.address, ip);
  assert.equal(created?.port, 2083);
  assert.equal(created?.server_id, secondServer.id);
});

test("phone taps can select an IPv6 server and a specific listener, then create the node", async (t) => {
  const listenerId = "6681a48f-6d42-4b71-93bf-1d2637db9874";
  const phoneServer = {
    ...secondServer,
    listener_mode: true,
    protocols: [
      {
        ...firstServer.protocols[0],
        listener_id: "d6c98765-a28b-4708-8d40-d86a1c40d916",
        transport: "tcp",
      },
      {
        ...firstServer.protocols[0],
        listener_id: listenerId,
        transport: "xhttp",
        path: "/phone",
      },
    ],
  };
  const creations = [];
  const page = await fixture(
    t,
    "admin",
    (path, request) => {
      if (path.endsWith("/admin/server/list")) {
        return { data: { list: [firstServer, phoneServer], total: 2 } };
      }
      if (path.endsWith("/admin/server/node/tags")) return { data: { tags: [] } };
      if (path.endsWith("/admin/server/node/create")) {
        creations.push(request.postDataJSON());
        return { data: { id: 10 } };
      }
    },
    { hasTouch: true, isMobile: true, viewport: { width: 375, height: 667 } }
  );

  await page.goto(`${origin}/#/dashboard/nodes`);
  await page.getByRole("button", { name: "Create Node", exact: true }).tap();
  const form = page.getByRole("dialog", { name: "Create Node" });
  const protocol = form.getByLabel("Protocol", { exact: true });
  const server = form.getByLabel("Server", { exact: true });
  assert.equal(await protocol.isDisabled(), true);
  await server.tap();
  const search = page.getByRole("searchbox", {
    name: "Search servers by name or address",
  });
  await search.fill("not present");
  await page.getByText("No matching servers.").waitFor();
  await search.fill("isvoro");
  await page.getByRole("button", { name: /HK-isvoro/ }).waitFor();
  await search.fill("db8::42");
  await page.getByRole("button", { name: /HK-isvoro/ }).tap();
  assert.equal(await protocol.innerText(), "Select protocol…");
  await protocol.tap();
  await page.getByRole("button", { name: /vless · xhttp/ }).tap();
  assert.equal(
    await form.getByLabel("Address", { exact: true }).inputValue(),
    ip
  );
  const port = form.getByRole("spinbutton", { name: "Port" });
  assert.equal(await port.inputValue(), "443");
  await port.fill("2083");
  const save = form.getByRole("button", { name: "Confirm", exact: true });
  const saveBounds = await save.boundingBox();
  assert.ok(saveBounds && saveBounds.y + saveBounds.height <= 667);
  await save.tap();
  await page.getByRole("button", { name: "Confirm save", exact: true }).tap();
  await form.waitFor({ state: "hidden" });
  assert.deepEqual(creations, [
    {
      name: phoneServer.name,
      server_id: phoneServer.id,
      listener_id: listenerId,
      protocol: "vless",
      address: ip,
      port: 2083,
      tags: [],
      enabled: false,
    },
  ]);
});

test("narrow phone node cards keep details, filters, and actions usable", async (t) => {
  const name = "HK-isvoro-Tokyo-Long-Route-Name-For-A-Narrow-Phone";
  const address = "2001:0db8:85a3:0000:0000:8a2e:0370:7334";
  const tag = "Long-mobile-node-permission-group-tag";
  const phoneNode = { ...nodes[1], name, address, tags: [tag] };
  const writes = [];
  const page = await fixture(
    t,
    "admin",
    (path, request) => {
      if (path.endsWith("/admin/server/list")) {
        return { data: { list: [firstServer, secondServer], total: 2 } };
      }
      if (path.endsWith("/admin/server/node/list")) {
        return { data: { list: [nodes[0], phoneNode, nodes[2]], total: 3 } };
      }
      if (path.endsWith("/admin/server/node/tags")) return { data: { tags: [] } };
      if (path.endsWith("/admin/server/node/status/toggle")) {
        const body = request.postDataJSON();
        writes.push(body);
        phoneNode.enabled = body.enable;
        return { data: {} };
      }
    },
    { hasTouch: true, isMobile: true, viewport: { width: 320, height: 700 } }
  );
  await page.goto(`${origin}/#/dashboard/nodes`);
  const card = page.getByRole("article", { name, exact: true });
  const title = card.getByRole("heading", { name, exact: true });
  await title.waitFor();
  await card
    .getByRole("button", { name: "Reorder", exact: true })
    .locator("svg")
    .waitFor();
  const filters = page.getByRole("group", { name: "Address type" });
  await filters.getByRole("button", { name: "IPv6", exact: true }).tap();
  await page
    .getByRole("article", { name: "Domain node", exact: true })
    .waitFor({ state: "hidden" });
  await card
    .getByRole("button", { name: "Reorder", exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(
    await filters
      .getByRole("button", { name: "IPv6", exact: true })
      .getAttribute("aria-pressed"),
    "true"
  );

  const copy = card.getByRole("button", { name: "Copy node address" });
  const dimensions = await copy.boundingBox();
  assert.ok(dimensions && dimensions.width >= 44 && dimensions.height >= 44);
  await copy.tap();
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("copied")),
    `[${address}]:443`
  );
  await card.getByText("Node details", { exact: true }).tap();
  await card.getByText(tag, { exact: true }).waitFor();
  assert.equal(
    await card.evaluate((element) => element.scrollWidth <= element.clientWidth),
    true
  );
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true
  );

  await Promise.all([
    page.waitForResponse((response) =>
      response.url().endsWith("/admin/server/node/status/toggle")
    ),
    card.getByRole("switch", { name: "Enabled", exact: true }).tap(),
  ]);
  await card.getByText("Disabled", { exact: true }).waitFor();
  assert.deepEqual(writes, [{ id: phoneNode.id, enable: false }]);
  await card.getByRole("button", { name: "Edit", exact: true }).tap();
  const editor = page.getByRole("dialog", { name: "Edit Node" });
  await editor.waitFor();
  assert.equal(
    await editor.getByLabel("Name", { exact: true }).inputValue(),
    name
  );
  const server = editor.getByLabel("Server", { exact: true });
  const body = editor.locator(".admin-workspace-dialog__body");
  const bodyHeight = await body.evaluate((element) => element.scrollHeight);
  await server.tap();
  const search = page.getByRole("searchbox", {
    name: "Search servers by name or address",
  });
  await search.waitFor();
  assert.equal(
    await body.evaluate((element) => element.scrollHeight),
    bodyHeight
  );
  await page.keyboard.press("Escape");
  await search.waitFor({ state: "hidden" });
  assert.equal(await server.getAttribute("aria-expanded"), "false");
  await editor.getByRole("button", { name: "Cancel", exact: true }).tap();
  await editor.waitFor({ state: "hidden" });

  await filters.getByRole("button", { name: "All", exact: true }).tap();
  await page.getByRole("article", { name: "Domain node", exact: true }).waitFor();
  await card.getByRole("button", { name: "Reorder", exact: true }).waitFor();
});

test("subscription uses the network header and keeps configuration and client actions accessible", async (t) => {
  const creations = [];
  const client = {
    id: 1,
    name: "Clash fixture",
    description: "Desktop and mobile client",
    output_format: "clash",
    user_agent: "clash-fixture",
    download_link: { android: "https://example.com/android" },
    is_default: false,
  };
  const page = await fixture(t, "admin", (path, request) => {
    if (path.endsWith("/admin/application/subscribe_application_list")) {
      return { data: { list: [client], total: 1 } };
    }
    if (path.endsWith("/admin/system/subscribe_config")) {
      return { data: { subscribe_path: "fixture-path", show_tutorial: true } };
    }
    if (path.endsWith("/admin/application/") && request.method() === "POST") {
      creations.push(request.postDataJSON());
      return { data: { id: 2 } };
    }
  });
  await page.goto(`${origin}/#/dashboard/subscribe`);
  const nav = page.getByRole("navigation", { name: "Network workspace switcher" });
  assert.equal(await nav.getByRole("link", { name: /Subscriptions/ }).getAttribute("aria-current"), "page");
  await page.getByRole("row").filter({ hasText: client.name }).waitFor();
  await page.getByRole("button", { name: "Subscription Configuration", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Subscription Configuration" });
  const pathField = settings.getByLabel("Subscription Path", { exact: true });
  await pathField.waitFor();
  assert.equal(await pathField.inputValue(), "fixture-path");
  await settings.getByRole("button", { name: "Cancel" }).click();
  await settings.waitFor({ state: "hidden" });

  await page.setViewportSize({ width: 375, height: 667 });
  const card = page.getByRole("article", { name: client.name });
  await card.getByText(client.description).waitFor();
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit Client" });
  const nameField = editor.getByLabel("Name", { exact: true });
  await nameField.waitFor();
  assert.equal(await nameField.inputValue(), client.name);
  await editor.getByRole("button", { name: "Cancel" }).click();
  await editor.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Add Client", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add Client" });
  await add.getByLabel("Name", { exact: true }).fill("New fixture client");
  await add.getByLabel("User agent", { exact: true }).fill("fixture-agent");
  await add.getByRole("tab", { name: "Templates" }).click();
  await add.getByLabel("Output Format", { exact: true }).selectOption("json");
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    true
  );
  await add.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Confirm save", exact: true }).click();
  await add.waitFor({ state: "hidden" });
  assert.equal(creations.length, 1);
  assert.equal(creations[0].output_format, "json");
});

test("multiplier periods can be edited and saved with the network layout on a phone", async (t) => {
  let periods = [{ start_time: "08:00:00", end_time: "09:00:00", multiplier: 2 }];
  const writes = [];
  const page = await fixture(
    t,
    "admin",
    (path, request) => {
      if (path.endsWith("/admin/system/get_node_multiplier")) {
        return { data: { periods } };
      }
      if (path.endsWith("/admin/system/set_node_multiplier")) {
        const body = request.postDataJSON();
        writes.push(body);
        periods = body.periods;
        return { data: {} };
      }
    },
    { hasTouch: true, isMobile: true, viewport: { width: 375, height: 667 } }
  );
  await page.goto(`${origin}/#/dashboard/servers?tab=multiplier`);
  const nav = page.getByRole("navigation", { name: "Network workspace switcher" });
  assert.equal(await nav.getByRole("link", { name: /Multiplier/ }).getAttribute("aria-current"), "page");
  const add = page.getByRole("button", { name: "Add period", exact: true });
  await add.tap();
  const second = page.getByRole("group", { name: "Period 2", exact: true });
  await second.getByLabel("Start time", { exact: true }).fill("23:00:00");
  await second.getByLabel("End time", { exact: true }).fill("01:00:00");
  await second.getByRole("spinbutton", { name: "Multiplier" }).fill("1.5");
  await page.getByRole("button", { name: "Save", exact: true }).tap();
  await page.getByRole("button", { name: "Confirm save", exact: true }).tap();
  await page.getByRole("button", { name: "Save", exact: true }).waitFor();
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].periods[0], { start_time: "08:00:00", end_time: "09:00:00", multiplier: 2 });
  assert.match(writes[0].periods[1].start_time, /^23:00(?::00)?$/);
  assert.match(writes[0].periods[1].end_time, /^01:00(?::00)?$/);
  assert.equal(writes[0].periods[1].multiplier, 1.5);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
});

test("mail history isolates HTML and blocks automatic external media loads", async (t) => {
  const page = await fixture(t, "admin", (path) => {
    if (path.endsWith("/marketing/email/batch/list")) {
      return {
        data: {
          list: [
            {
              id: 1,
              subject: "Preview fixture",
              status: 2,
              total: 1,
              current: 1,
              content:
                '<p style="color: navy">Isolated preview</p><img src="https://preview.example.test/remote.png" alt="Optional image">',
            },
          ],
          total: 1,
        },
      };
    }
  });
  const external = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname === "preview.example.test") {
      external.push(request.url());
    }
  });
  await page.goto(`${origin}/#/dashboard/marketing`);
  await page.getByRole("button", { name: /Email Task Manager/i }).click();
  const row = page.getByRole("row").filter({ hasText: "Preview fixture" });
  await row.getByRole("button", { name: "Email Content", exact: true }).click();
  const iframe = page.locator('iframe[title="Email Content"]');
  const frame = iframe.contentFrame();
  const content = frame.getByText("Isolated preview");
  await content.waitFor();
  assert.equal(await iframe.getAttribute("sandbox"), "");
  assert.equal(await iframe.getAttribute("referrerpolicy"), "no-referrer");
  assert.equal(
    await frame.getByAltText("Optional image").getAttribute("src"),
    null
  );
  assert.equal(
    await content.evaluate((element) => getComputedStyle(element).color),
    "rgb(0, 0, 128)"
  );
  assert.deepEqual(external, []);
});
