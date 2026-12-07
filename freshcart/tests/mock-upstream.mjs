import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

/**
 * Minimal synthetic upstream for route-level checkout tests.
 *
 * It implements only the endpoints the BFF calls during registration, session
 * creation, and confirmation. Test code controls the order history and response
 * delays through `/__mock/*` endpoints; no real network or payment is involved.
 */

const PRODUCT_ID = "a".repeat(24);
const CART_ID = "b".repeat(24);

function randomId() {
  return randomBytes(12).toString("hex");
}

function sendJson(res, status, body, headers = {}) {
  if (res.destroyed) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(payload),
    ...headers,
  });
  res.end(payload);
}

function readJson(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function cartBody() {
  return {
    status: "success",
    message: "cart",
    numOfCartItems: 1,
    cartId: CART_ID,
    data: {
      _id: CART_ID,
      cartOwner: "mock",
      totalCartPrice: 149,
      products: [
        {
          _id: "c".repeat(24),
          count: 1,
          price: 149,
          product: {
            _id: PRODUCT_ID,
            id: PRODUCT_ID,
            title: "Synthetic product",
            quantity: 50,
            imageCover: "",
            ratingsAverage: 0,
            ratingsQuantity: 0,
            category: { _id: randomId(), name: "Test", slug: "test", image: "" },
            brand: { _id: randomId(), name: "Test", slug: "test", image: "" },
            subcategory: [],
          },
        },
      ],
    },
  };
}

function buildOrder(user, spec) {
  const now = Date.now();
  const ageMs = Number.isFinite(spec.ageMs) ? Math.max(0, spec.ageMs) : 30_000;
  const createdAt = new Date(now - ageMs).toISOString();
  const paymentMethodType = spec.paymentMethodType ?? "card";
  const isPaid = spec.isPaid ?? true;
  const taxPrice = Number.isFinite(spec.taxPrice) ? spec.taxPrice : 20;
  const shippingPrice = Number.isFinite(spec.shippingPrice)
    ? spec.shippingPrice
    : 100;

  const itemSpecs =
    Array.isArray(spec.items) && spec.items.length > 0
      ? spec.items
      : [
          {
            productId: spec.cartProductId ?? PRODUCT_ID,
            count: spec.count ?? 1,
            price: 149,
            title: "Synthetic product",
            imageCover: "",
          },
        ];

  const cartItems = itemSpecs.map((item) => {
    const productId = item.productId ?? PRODUCT_ID;
    return {
      _id: randomId(),
      count: Number.isFinite(item.count) ? item.count : 1,
      price: Number.isFinite(item.price) ? item.price : 149,
      product: {
        _id: productId,
        id: productId,
        title: item.title ?? "Synthetic product",
        quantity: 50,
        imageCover: item.imageCover ?? "",
        ratingsAverage: 0,
        ratingsQuantity: 0,
        category: { _id: randomId(), name: "Test", slug: "test", image: "" },
        brand: { _id: randomId(), name: "Test", slug: "test", image: "" },
        subcategory: [],
      },
    };
  });

  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.count,
    0,
  );

  return {
    _id: spec.id ?? randomId(),
    user: { _id: user.id, name: user.name, email: user.email },
    paymentMethodType,
    isPaid,
    isDelivered: spec.isDelivered ?? false,
    createdAt,
    updatedAt: createdAt,
    cartItems,
    shippingAddress: spec.shippingAddress ?? {
      name: user.name,
      details: "12 Checkout Street",
      city: "Cairo",
      phone: user.phone ?? "01000000000",
    },
    taxPrice,
    shippingPrice,
    totalOrderPrice: Number.isFinite(spec.totalOrderPrice)
      ? spec.totalOrderPrice
      : subtotal + taxPrice + shippingPrice,
  };
}

export function createMockUpstream() {
  /** token -> user */
  const users = new Map();
  /** userId -> order array */
  const orders = new Map();
  /** userId -> address array */
  const addresses = new Map();
  const config = {
    cartDelayMs: 0,
    sessionDelayMs: 0,
    cashDelayMs: 0,
    orderListStatus: 0,
    profileStatus: 0,
    passwordStatus: 0,
    addressListStatus: 0,
    addressAddStatus: 0,
    addressDeleteStatus: 0,
  };
  const stats = {
    orderListReads: 0,
    orderDetailReads: 0,
    checkoutSessionRequests: 0,
    cashOrderRequests: 0,
    signinRequests: 0,
    profileUpdates: 0,
    passwordChanges: 0,
    addressListReads: 0,
    addressAdds: 0,
    addressDeletes: 0,
    /** Last body the BFF sent to updateMe, for omission assertions. */
    lastProfilePayload: null,
    /** Last body the BFF sent to the synthetic address endpoint. */
    lastAddressPayload: null,
    /** Last id the BFF sent to the synthetic DELETE endpoint. */
    lastAddressDeleteId: null,
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://mock");
    const pathname = url.pathname;

    if (pathname === "/__mock/config" && req.method === "POST") {
      const body = await readJson(req);
      config.cartDelayMs = Number(body.cartDelayMs) || 0;
      config.sessionDelayMs = Number(body.sessionDelayMs) || 0;
      config.cashDelayMs = Number(body.cashDelayMs) || 0;
      config.orderListStatus = Number(body.orderListStatus) || 0;
      config.profileStatus = Number(body.profileStatus) || 0;
      config.passwordStatus = Number(body.passwordStatus) || 0;
      config.addressListStatus = Number(body.addressListStatus) || 0;
      config.addressAddStatus = Number(body.addressAddStatus) || 0;
      config.addressDeleteStatus = Number(body.addressDeleteStatus) || 0;
      return sendJson(res, 200, { ...config });
    }

    if (pathname === "/__mock/orders" && req.method === "POST") {
      const body = await readJson(req);
      const userId = body.userId;
      if (typeof userId !== "string") {
        return sendJson(res, 400, { message: "userId is required" });
      }
      // Find the user, falling back to a synthetic record for ownership.
      const user =
        [...users.values()].find((candidate) => candidate.id === userId) ?? {
          id: userId,
          name: "Synthetic User",
          email: "synthetic@example.com",
          phone: "01000000000",
        };
      const specs = Array.isArray(body.orders) ? body.orders : [];
      orders.set(
        userId,
        specs.map((spec) => buildOrder(user, spec)),
      );
      return sendJson(res, 200, { count: specs.length });
    }

    if (pathname === "/__mock/stats" && req.method === "GET") {
      return sendJson(res, 200, { ...stats });
    }

    if (pathname === "/__mock/reset" && req.method === "POST") {
      users.clear();
      orders.clear();
      addresses.clear();
      config.cartDelayMs = 0;
      config.sessionDelayMs = 0;
      config.cashDelayMs = 0;
      config.orderListStatus = 0;
      config.profileStatus = 0;
      config.passwordStatus = 0;
      config.addressListStatus = 0;
      config.addressAddStatus = 0;
      config.addressDeleteStatus = 0;
      stats.orderListReads = 0;
      stats.orderDetailReads = 0;
      stats.checkoutSessionRequests = 0;
      stats.cashOrderRequests = 0;
      stats.signinRequests = 0;
      stats.profileUpdates = 0;
      stats.passwordChanges = 0;
      stats.addressListReads = 0;
      stats.addressAdds = 0;
      stats.addressDeletes = 0;
      stats.lastProfilePayload = null;
      stats.lastAddressPayload = null;
      stats.lastAddressDeleteId = null;
      return sendJson(res, 200, { reset: true });
    }

    const token = req.headers["token"];
    const user =
      typeof token === "string" ? users.get(token) : undefined;

    const requireUser = () => {
      if (user) return true;
      sendJson(res, 401, { message: "unauthorized" });
      return false;
    };

    if (pathname === "/api/v1/auth/signup" && req.method === "POST") {
      const body = await readJson(req);
      const id = randomId();
      const nextToken = `mock.${id}.${randomBytes(8).toString("hex")}`;
      const nextUser = {
        id,
        name: typeof body.name === "string" ? body.name : "Mock User",
        email: typeof body.email === "string" ? body.email : "mock@example.com",
        phone: typeof body.phone === "string" ? body.phone : "01000000000",
        role: "user",
        password: typeof body.password === "string" ? body.password : "",
      };
      users.set(nextToken, nextUser);
      orders.set(id, []);
      addresses.set(id, []);
      return sendJson(res, 201, {
        message: "success",
        user: {
          _id: id,
          name: nextUser.name,
          email: nextUser.email,
          role: nextUser.role,
        },
        token: nextToken,
      });
    }

    if (pathname === "/api/v1/auth/verifyToken" && req.method === "GET") {
      if (!requireUser()) return;
      return sendJson(res, 200, {
        message: "verified",
        decoded: {
          id: user.id,
          name: user.name,
          role: user.role,
          iat: Math.floor(Date.now() / 1000) - 60,
          exp: Math.floor(Date.now() / 1000) + 3600,
        },
      });
    }

    if (pathname === "/api/v1/auth/signin" && req.method === "POST") {
      const body = await readJson(req);
      const email = String(body.email ?? "").toLowerCase();
      const found = [...users.values()].find(
        (candidate) => candidate.email?.toLowerCase() === email,
      );

      if (!found || found.password !== body.password) {
        return sendJson(res, 401, { message: "Incorrect email or password." });
      }

      stats.signinRequests += 1;
      const nextToken = `mock.${found.id}.${randomBytes(8).toString("hex")}`;
      // Keep existing tokens valid, mirroring the real API's lack of JWT
      // revocation. Only the BFF's cookie decides which token is used.
      users.set(nextToken, found);
      return sendJson(res, 200, {
        message: "success",
        user: {
          _id: found.id,
          name: found.name,
          email: found.email,
          role: found.role,
        },
        token: nextToken,
      });
    }

    if (pathname === "/api/v1/users/updateMe/" && req.method === "PUT") {
      if (!requireUser()) return;

      stats.profileUpdates += 1;
      const body = await readJson(req);
      stats.lastProfilePayload = body;

      if (config.profileStatus >= 400) {
        return sendJson(res, config.profileStatus, {
          message: "synthetic profile failure",
        });
      }

      // Reproduce the upstream bug so a test can prove the BFF omits an
      // unchanged email instead of relying on the mock being forgiving.
      if (
        typeof body.email === "string" &&
        body.email.toLowerCase() === user.email?.toLowerCase()
      ) {
        return sendJson(res, 400, { message: "E-mail already in use" });
      }

      if (typeof body.name === "string") user.name = body.name;
      if (typeof body.email === "string") user.email = body.email;
      if (typeof body.phone === "string") user.phone = body.phone;

      return sendJson(res, 200, {
        message: "success",
        user: {
          _id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        },
      });
    }

    if (
      pathname === "/api/v1/users/changeMyPassword" &&
      req.method === "PUT"
    ) {
      if (!requireUser()) return;

      const body = await readJson(req);

      if (config.passwordStatus >= 400) {
        return sendJson(res, config.passwordStatus, {
          message: "synthetic password failure",
        });
      }

      if (body.currentPassword !== user.password) {
        return sendJson(res, 400, {
          message: "Incorrect current password.",
        });
      }

      if (
        typeof body.password !== "string" ||
        body.password.length < 8 ||
        body.password.length > 72
      ) {
        return sendJson(res, 400, {
          message: "Password must be between 8 and 72 characters.",
        });
      }

      if (body.password !== body.rePassword) {
        return sendJson(res, 400, { message: "Passwords do not match." });
      }

      stats.passwordChanges += 1;
      user.password = body.password;
      const nextToken = `mock.${user.id}.${randomBytes(8).toString("hex")}`;
      // The real endpoint returns a new token but does not revoke the old one.
      users.set(nextToken, user);
      return sendJson(res, 200, {
        message: "success",
        user: {
          _id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        token: nextToken,
      });
    }

    if (pathname === "/api/v1/products" && req.method === "GET") {
      // Minimal catalogue probe used by /api/health.
      return sendJson(res, 200, {
        results: 1,
        metadata: { currentPage: 1, numberOfPages: 1, limit: 1 },
        data: [
          {
            _id: PRODUCT_ID,
            id: PRODUCT_ID,
            title: "Synthetic product",
            price: 149,
            quantity: 50,
            imageCover: "",
            images: [],
            ratingsAverage: 0,
            ratingsQuantity: 0,
            category: { _id: randomId(), name: "Test", slug: "test", image: "" },
            brand: { _id: randomId(), name: "Test", slug: "test", image: "" },
            subcategory: [],
          },
        ],
      });
    }

    if (pathname === "/api/v1/addresses" && req.method === "GET") {
      if (!requireUser()) return;
      stats.addressListReads += 1;

      if (config.addressListStatus >= 400) {
        return sendJson(res, config.addressListStatus, {
          message: "synthetic address list failure",
        });
      }

      const list = addresses.get(user.id) ?? [];
      return sendJson(res, 200, {
        results: list.length,
        status: "success",
        data: list,
      });
    }

    if (pathname === "/api/v1/addresses" && req.method === "POST") {
      if (!requireUser()) return;

      stats.addressAdds += 1;
      const body = await readJson(req);
      stats.lastAddressPayload = body;

      if (config.addressAddStatus >= 400) {
        return sendJson(res, config.addressAddStatus, {
          message: "synthetic address add failure",
        });
      }

      const list = addresses.get(user.id) ?? [];
      const next = [
        ...list,
        {
          _id: randomId(),
          ...(typeof body.name === "string" ? { name: body.name } : {}),
          details: typeof body.details === "string" ? body.details : "",
          phone: typeof body.phone === "string" ? body.phone : "",
          city: typeof body.city === "string" ? body.city : "",
        },
      ];
      addresses.set(user.id, next);

      return sendJson(res, 200, {
        status: "success",
        message: "Address added successfully",
        data: next,
      });
    }

    if (
      pathname.startsWith("/api/v1/addresses/") &&
      req.method === "DELETE"
    ) {
      if (!requireUser()) return;

      stats.addressDeletes += 1;
      const addressId = decodeURIComponent(
        pathname.slice("/api/v1/addresses/".length),
      );
      stats.lastAddressDeleteId = addressId;

      if (config.addressDeleteStatus >= 400) {
        return sendJson(res, config.addressDeleteStatus, {
          message: "synthetic address delete failure",
        });
      }

      // Mirror the real upstream: a malformed ObjectId is a 500 CastError.
      if (!/^[a-f0-9]{24}$/i.test(addressId)) {
        return sendJson(res, 500, {
          message: `Cast to ObjectId failed for value "${addressId}"`,
        });
      }

      // The upstream is owner-scoped and reports success even when the id is
      // absent from the caller's list. The BFF ownership pre-check is what the
      // tests exercise; this handler intentionally does not leak the difference.
      const list = addresses.get(user.id) ?? [];
      const next = list.filter((entry) => entry._id !== addressId);
      addresses.set(user.id, next);

      return sendJson(res, 200, {
        status: "success",
        message: "Address removed successfully",
        data: next,
      });
    }

    if (pathname === "/api/v2/cart" && req.method === "GET") {
      if (!requireUser()) return;
      const delay = config.cartDelayMs;
      if (delay > 0) {
        setTimeout(() => sendJson(res, 200, cartBody()), delay);
      } else {
        sendJson(res, 200, cartBody());
      }
      return;
    }

    if (
      pathname.startsWith("/api/v1/orders/checkout-session/") &&
      req.method === "POST"
    ) {
      if (!requireUser()) return;
      stats.checkoutSessionRequests += 1;
      const origin = url.searchParams.get("url") ?? "http://127.0.0.1";
      const session = {
        url: `https://checkout.stripe.com/c/pay/cs_mock_${randomBytes(8).toString("hex")}`,
        success_url: `${origin}/allorders`,
        cancel_url: `${origin}/cart`,
      };
      const delay = config.sessionDelayMs;
      if (delay > 0) {
        setTimeout(
          () => sendJson(res, 200, { status: "success", session }),
          delay,
        );
      } else {
        sendJson(res, 200, { status: "success", session });
      }
      return;
    }

    if (
      pathname.startsWith("/api/v2/orders/") &&
      req.method === "POST" &&
      !pathname.startsWith("/api/v2/orders/user/")
    ) {
      if (!requireUser()) return;
      stats.cashOrderRequests += 1;
      const order = buildOrder(user, { paymentMethodType: "cash", isPaid: false });
      order._id = randomId();
      orders.set(user.id, [order, ...(orders.get(user.id) ?? [])]);
      const response = {
        status: "success",
        message: "order created",
        user: { _id: user.id, name: user.name, email: user.email },
        pricing: {
          cartPrice: 149,
          taxPrice: 20,
          shippingPrice: 100,
          totalOrderPrice: 269,
        },
        data: order,
      };
      const delay = config.cashDelayMs;
      if (delay > 0) {
        setTimeout(() => sendJson(res, 201, response), delay);
      } else {
        sendJson(res, 201, response);
      }
      return;
    }

    if (
      pathname.startsWith("/api/v1/orders/user/") &&
      req.method === "GET"
    ) {
      if (!requireUser()) return;
      const userId = decodeURIComponent(
        pathname.slice("/api/v1/orders/user/".length),
      );
      stats.orderListReads += 1;
      if (config.orderListStatus >= 400) {
        return sendJson(res, config.orderListStatus, {
          message: "synthetic order list failure",
        });
      }
      return sendJson(res, 200, orders.get(userId) ?? []);
    }

    // The real upstream has an order-detail endpoint without ownership checks.
    // The BFF must never call it; this handler counts any read so tests can
    // prove that the detail page only uses the session-scoped list.
    if (
      (pathname.startsWith("/api/v1/orders/") ||
        pathname.startsWith("/api/v2/orders/")) &&
      req.method === "GET"
    ) {
      const prefix = pathname.startsWith("/api/v1/orders/")
        ? "/api/v1/orders/"
        : "/api/v2/orders/";
      const remainder = pathname.slice(prefix.length);
      if (remainder && !remainder.includes("/")) {
        stats.orderDetailReads += 1;
        const found = [...orders.values()]
          .flat()
          .find((order) => order._id === remainder);
        if (found) return sendJson(res, 200, { data: found });
        return sendJson(res, 404, { message: "order not found" });
      }
    }

    return sendJson(res, 404, { message: "not found" });
  });

  return {
    url: null,
    listen() {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          this.url = `http://127.0.0.1:${address.port}`;
          resolve(this.url);
        });
      });
    },
    close() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
