import {
  BASE,
  ORIGIN,
  assert,
  cookieHeader,
  jsonHeaders,
  registerAccount,
  request,
  uniqueAccount,
  waitForServer,
} from "./lib.mjs";

await waitForServer();

console.log("\n1. Health + homepage");
{
  const { response, body } = await request("/api/health");
  assert(response.ok && body.ok === true, "health reports upstream reachable");

  const home = await fetch(`${BASE}/`);
  const html = await home.text();
  assert(home.ok && html.includes("FreshCart"), "homepage renders FreshCart");

  assert(
    html.includes('href="/products"') &&
      html.includes('href="/categories"') &&
      html.includes('href="/brands"'),
    "header and hero link to the storefront routes",
  );
  assert(
    html.includes('action="/products"') &&
      html.includes('method="get"') &&
      html.includes('name="keyword"'),
    "search submits a keyword to /products as a GET form",
  );
  assert(
    html.includes("Shop by category") && html.includes("Fresh arrivals"),
    "homepage renders its category and product sections",
  );
  assert(
    html.includes("Built with Next.js and the Route E-Commerce API."),
    "shared footer renders",
  );
  assert(
    !html.includes("Foundation checklist"),
    "foundation placeholder was replaced",
  );

  const latest = await request("/api/products?limit=8");
  assert(latest.body.data.length > 0, "homepage product source is available");
  assert(
    latest.body.data.some((product) =>
      html.includes(`href="/products/${product._id}"`),
    ),
    "homepage renders real products from the API",
  );

  const homeCategories = await request("/api/categories");
  assert(
    homeCategories.body.data.some((category) =>
      html.includes(`href="/categories/${category._id}"`),
    ),
    "homepage renders real categories from the API",
  );
}

console.log("\n2. Catalogue list + search");
let seedProduct;
let seedCategory;
{
  const { body } = await request("/api/products?limit=3");
  assert(body.results > 0, "catalogue returns products");
  assert(body.data.length === 3, "limit=3 returns 3 products");

  seedProduct = body.data[0];
  const keyword =
    seedProduct.title.split(/\s+/).find((word) => word.length >= 4) ??
    seedProduct.title;

  const search = await request(
    `/api/products?keyword=${encodeURIComponent(keyword)}&limit=10`,
  );
  assert(search.body.results > 0, `keyword search returns results (${keyword})`);
  assert(
    search.body.data.every((product) =>
      `${product.title} ${product.description} ${product.category.name} ${product.brand.name}`
        .toLowerCase()
        .includes(keyword.toLowerCase()),
    ),
    "search results match the keyword",
  );

  const empty = await request("/api/products?keyword=zzzznotathing");
  assert(empty.body.results === 0, "unknown keyword returns zero results");
}

console.log("\n3. Filters, sorting, pagination");
{
  const categories = await request("/api/categories");
  assert(categories.body.results > 0, "categories are returned");

  // Categories are not guaranteed to be populated in list order.
  let byCategory;
  for (const candidate of categories.body.data) {
    const result = await request(
      `/api/products?category=${candidate._id}&limit=50`,
    );
    if (result.body.results > 0) {
      seedCategory = candidate;
      byCategory = result;
      break;
    }
  }

  assert(Boolean(byCategory), "at least one category has products");
  assert(byCategory.body.results > 0, "category filter returns products");
  assert(
    byCategory.body.data.every(
      (product) => product.category._id === seedCategory._id,
    ),
    "category filter only returns that category",
  );

  const sorted = await request("/api/products?sort=price&limit=50");
  const prices = sorted.body.data.map((product) => product.price);
  assert(
    prices.every((price, index) => index === 0 || prices[index - 1] <= price),
    "sort=price is ascending",
  );

  const priced = await request(
    "/api/products?minPrice=100&maxPrice=500&limit=50",
  );
  assert(
    priced.body.data.every(
      (product) => product.price >= 100 && product.price <= 500,
    ),
    "price range filter is applied",
  );

  const pageTwo = await request("/api/products?page=2&limit=2");
  assert(
    pageTwo.body.metadata.currentPage === 2 &&
      pageTwo.body.metadata.prevPage === 1,
    "pagination metadata is correct",
  );
  assert(pageTwo.body.data.length === 2, "page 2 returns a full page");

  const clamped = await request("/api/products?limit=500");
  assert(
    clamped.body.data.length === Math.min(50, clamped.body.results),
    "limit is clamped to 50",
  );
}

console.log("\n4. Brands, subcategories, details, reviews");
{
  const brands = await request("/api/brands");
  assert(brands.body.results > 0, "brands are returned");

  const subcategories = await request("/api/subcategories");
  assert(subcategories.body.results > 0, "subcategories are returned");

  const categorySubs = await request(
    `/api/categories/${seedCategory._id}/subcategories`,
  );
  assert(
    Array.isArray(categorySubs.body.data),
    "category subcategories returned",
  );

  const detail = await request(`/api/products/${seedProduct._id}`);
  assert(
    detail.body.data._id === seedProduct._id,
    "product detail returns the product",
  );
  assert(
    Array.isArray(detail.body.data.reviews),
    "product detail embeds reviews",
  );

  const reviews = await request(
    `/api/products/${seedProduct._id}/reviews?limit=5`,
  );
  assert(Array.isArray(reviews.body.data), "product reviews endpoint works");

  const missing = await request("/api/products/000000000000000000000000");
  assert(missing.response.status === 404, "unknown product returns 404");
}

console.log("\n5. Phase 3 catalog pages");
{
  const productsPage = await fetch(`${BASE}/products`);
  const productsHtml = await productsPage.text();
  assert(productsPage.ok, "products page renders");
  assert(
    productsHtml.includes("Shop the catalogue") &&
      productsHtml.includes("All products"),
    "products page has its heading",
  );
  assert(
    productsHtml.includes("Category") &&
      productsHtml.includes("Brand") &&
      productsHtml.includes("Price (EGP)") &&
      productsHtml.includes("Rating"),
    "products page renders filter controls",
  );
  assert(
    productsHtml.includes("Sort products") &&
      productsHtml.includes("Newest first"),
    "products page renders sort control",
  );
  assert(
    productsHtml.includes(`href="/products/${seedProduct._id}"`),
    "products page renders real product cards",
  );

  const emptySearch = await fetch(`${BASE}/products?keyword=`);
  const emptySearchHtml = await emptySearch.text();
  assert(
    emptySearch.ok &&
      emptySearchHtml.includes(`href="/products/${seedProduct._id}"`),
    "empty keyword shows the full catalogue",
  );

  const keyword =
    seedProduct.title.split(/\s+/).find((word) => word.length >= 4) ??
    seedProduct.title;
  const searchPage = await fetch(
    `${BASE}/products?keyword=${encodeURIComponent(keyword)}`,
  );
  const searchHtml = await searchPage.text();
  assert(
    searchPage.ok &&
      searchHtml.includes(`href="/products/${seedProduct._id}"`),
    `search page renders a matching product (${keyword})`,
  );
  assert(
    searchHtml.includes("Search results for"),
    "search page labels the query",
  );

  const noMatch = await fetch(`${BASE}/products?keyword=zzzznotathing`);
  const noMatchHtml = await noMatch.text();
  assert(
    noMatch.ok && /No products match/i.test(noMatchHtml),
    "non-matching search shows an empty state",
  );
  assert(
    !noMatchHtml.includes(`href="/products/${seedProduct._id}"`),
    "non-matching search hides product cards",
  );

  const multiTerm = seedProduct.title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
  const multiPage = await fetch(
    `${BASE}/products?keyword=${encodeURIComponent(multiTerm)}`,
  );
  const multiHtml = await multiPage.text();
  assert(
    multiPage.ok &&
      multiHtml.includes(`href="/products/${seedProduct._id}"`),
    `multi-term search returns the product (${multiTerm})`,
  );

  const combinedParams = new URLSearchParams({
    category: seedProduct.category._id,
    brand: seedProduct.brand._id,
    minPrice: String(Math.max(0, Math.floor(seedProduct.price) - 1)),
    maxPrice: String(Math.ceil(seedProduct.price) + 1),
    minRating: String(Math.floor(seedProduct.ratingsAverage)),
    sort: "price",
    limit: "50",
  });
  const combinedPage = await fetch(
    `${BASE}/products?${combinedParams.toString()}`,
  );
  const combinedHtml = await combinedPage.text();
  assert(
    combinedPage.ok &&
      combinedHtml.includes(`href="/products/${seedProduct._id}"`),
    "combined filters return the matching product",
  );
  assert(
    combinedHtml.includes("Price: low to high"),
    "sort label is rendered",
  );

  const pageTwoApi = await request("/api/products?page=2&limit=12");
  assert(
    pageTwoApi.body.metadata.numberOfPages > 1,
    "catalogue has more than one page",
  );
  const pageTwo = await fetch(`${BASE}/products?page=2`);
  const pageTwoHtml = await pageTwo.text();
  const firstPageTwoProduct = pageTwoApi.body.data[0];
  assert(
    pageTwo.ok &&
      pageTwoHtml.includes(`href="/products/${firstPageTwoProduct._id}"`),
    "page 2 renders the expected products",
  );
  assert(
    pageTwoHtml.includes('aria-current="page"'),
    "pagination marks the current page",
  );

  const lastPage = pageTwoApi.body.metadata.numberOfPages;
  const lastPageApi = await request(`/api/products?page=${lastPage}&limit=12`);
  const outOfRange = await fetch(`${BASE}/products?page=999`);
  const outOfRangeHtml = await outOfRange.text();
  assert(outOfRange.ok, "out-of-range page still renders");
  assert(
    outOfRangeHtml.includes(
      `href="/products/${lastPageApi.body.data[0]._id}"`,
    ),
    "out-of-range page clamps to the last page",
  );
  assert(
    !/No products match/i.test(outOfRangeHtml),
    "out-of-range page does not show an empty state",
  );

  const missingProduct = await fetch(
    `${BASE}/products/000000000000000000000000`,
  );
  const missingProductHtml = await missingProduct.text();
  assert(
    missingProduct.status === 404,
    "invalid product page returns 404",
  );
  assert(
    /couldn't find that product/i.test(missingProductHtml),
    "invalid product page shows a not-found message",
  );

  const detail = await fetch(`${BASE}/products/${seedProduct._id}`);
  const detailHtml = await detail.text();
  assert(detail.ok, "product detail page renders");
  assert(
    detailHtml.includes(seedProduct.title),
    "product detail shows the title",
  );
  assert(
    detailHtml.includes("Add to cart") &&
      detailHtml.includes("Add to wishlist"),
    "product detail shows cart and wishlist actions",
  );
  assert(
    detailHtml.includes("purchase-availability-note"),
    "product detail explains stock-checked purchase actions",
  );
  assert(
    detailHtml.includes("What shoppers are saying"),
    "product detail renders the reviews section",
  );
  assert(
    detailHtml.includes("Product description") &&
      detailHtml.includes("Product details"),
    "product detail renders product information",
  );

  const detailProductLinks = [
    ...detailHtml.matchAll(/href="\/products\/([a-f0-9]{24})"/g),
  ].map((match) => match[1]);
  assert(
    detailProductLinks.some((id) => id !== seedProduct._id),
    "product detail renders related products",
  );

  const categoriesPage = await fetch(`${BASE}/categories`);
  const categoriesHtml = await categoriesPage.text();
  assert(categoriesPage.ok, "categories page renders");
  assert(
    categoriesHtml.includes("Shop by category") &&
      categoriesHtml.includes(seedCategory.name),
    "categories page lists a real category",
  );

  const categoryProduct = (
    await request(`/api/products?category=${seedCategory._id}&limit=1`)
  ).body.data[0];
  const categoryDetail = await fetch(
    `${BASE}/categories/${seedCategory._id}`,
  );
  const categoryDetailHtml = await categoryDetail.text();
  assert(
    categoryDetail.ok &&
      categoryDetailHtml.includes(seedCategory.name),
    "category detail page renders",
  );
  assert(
    categoryDetailHtml.includes(
      `href="/products/${categoryProduct._id}"`,
    ),
    "category detail page renders its products",
  );
  const missingCategory = await fetch(
    `${BASE}/categories/000000000000000000000000`,
  );
  assert(
    missingCategory.status === 404,
    "invalid category page returns 404",
  );

  const brandsPage = await fetch(`${BASE}/brands`);
  const brandsHtml = await brandsPage.text();
  assert(brandsPage.ok, "brands page renders");
  const brandList = await request("/api/brands");
  const brandWithProducts =
    brandList.body.data.find(
      (brand) => brand._id === seedProduct.brand._id,
    ) ?? brandList.body.data[0];
  assert(
    brandsHtml.includes("Shop by brand") &&
      brandsHtml.includes(brandWithProducts.name),
    "brands page lists a real brand",
  );

  const brandProduct = (
    await request(`/api/products?brand=${brandWithProducts._id}&limit=1`)
  ).body.data[0];
  const brandDetail = await fetch(
    `${BASE}/brands/${brandWithProducts._id}`,
  );
  const brandDetailHtml = await brandDetail.text();
  assert(
    brandDetail.ok &&
      brandDetailHtml.includes(brandWithProducts.name),
    "brand detail page renders",
  );
  if (brandProduct) {
    assert(
      brandDetailHtml.includes(`href="/products/${brandProduct._id}"`),
      "brand detail page renders its products",
    );
  }
  const missingBrand = await fetch(
    `${BASE}/brands/000000000000000000000000`,
  );
  assert(
    missingBrand.status === 404,
    "invalid brand page returns 404",
  );
}

console.log("\n6. Registration, cookies, CSRF, session");
const account = uniqueAccount();
let sessionCookie = "";
let userId = "";
{
  const anonymous = await request("/api/auth/session");
  assert(anonymous.body.user === null, "anonymous session returns null");

  const blocked = await request("/api/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://evil.example",
    },
    body: JSON.stringify({
      email: account.email,
      password: account.password,
    }),
  });
  assert(blocked.response.status === 403, "cross-origin login is blocked");

  const registered = await registerAccount(account);
  userId = registered.id;
  assert(Boolean(registered.cookies), "registration sets session cookies");

  const wrong = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      password: `${account.password}-wrong`,
    }),
  });
  assert(wrong.response.status === 401, "wrong password returns 401");
  assert(
    /incorrect email or password/i.test(wrong.body.message),
    "wrong password keeps the generic message",
  );

  const login = await request("/api/auth/login", {
    method: "POST",
    headers: jsonHeaders(),
    body: JSON.stringify({
      email: account.email,
      password: account.password,
    }),
  });
  assert(login.response.status === 200, "login succeeds");
  assert(login.body.user.id === userId, "login returns the verified id");

  const rawCookies = login.response.headers.getSetCookie();
  const tokenCookie = rawCookies.find((cookie) =>
    cookie.startsWith("fc_token="),
  );
  assert(Boolean(tokenCookie), "token cookie is set");
  assert(/HttpOnly/i.test(tokenCookie), "token cookie is HttpOnly");
  assert(/SameSite=lax/i.test(tokenCookie), "token cookie is SameSite=Lax");
  if (process.env.EXPECT_SECURE === "1") {
    assert(/Secure/i.test(tokenCookie), "token cookie is Secure in production");
  }
  sessionCookie = cookieHeader(login.response);

  const session = await request("/api/auth/session", {
    headers: { Cookie: sessionCookie },
  });
  assert(session.body.user?.id === userId, "session is restored from the cookie");
  assert(
    session.body.user?.email === account.email,
    "session hint restores email",
  );

  const update = await request("/api/account", {
    method: "PUT",
    headers: jsonHeaders({ Cookie: sessionCookie }),
    body: JSON.stringify({ name: "FreshCart Updated User" }),
  });
  assert(update.response.status === 200, "account update succeeds");
  assert(
    update.body.user.name === "FreshCart Updated User",
    "account update returns the user",
  );

  const unauthorized = await request("/api/account", {
    method: "PUT",
    headers: jsonHeaders(),
    body: JSON.stringify({ name: "Nobody" }),
  });
  assert(
    unauthorized.response.status === 401,
    "account update without session is rejected",
  );
}

console.log("\n7. Logout + protected route redirect");
{
  const logout = await request("/api/auth/logout", {
    method: "POST",
    headers: { Origin: ORIGIN, Cookie: sessionCookie },
  });
  assert(logout.response.status === 200, "logout succeeds");
  const cleared = logout.response.headers.getSetCookie();
  assert(
    cleared.some(
      (cookie) =>
        cookie.startsWith("fc_token=") && /Max-Age=0/i.test(cookie),
    ),
    "logout clears the token cookie",
  );

  const protectedPage = await fetch(`${BASE}/account`, { redirect: "manual" });
  assert(
    protectedPage.status === 307 || protectedPage.status === 302,
    "protected page redirects",
  );
  const location = protectedPage.headers.get("location") ?? "";
  assert(
    location.includes("/login") && location.includes("next=%2Faccount"),
    `protected redirect includes next path (got ${location})`,
  );
}

console.log("\nAll smoke tests passed.");
