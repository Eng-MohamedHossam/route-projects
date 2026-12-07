import assert from "node:assert/strict";

import {
  addressFormSchema,
  addressInputSchema,
  parseAddressId,
} from "./.tmp/addresses.js";

/**
 * Pure address-book validation tests. The upstream accepts invalid address
 * bodies, so these rules are the only real gate before a mutation.
 */

console.log("\nAddress-book validation");

const valid = {
  name: "  FreshCart Test  ",
  details: "  12 Checkout Street  ",
  phone: "  01012345678  ",
  city: "  Cairo  ",
};

{
  const parsed = addressInputSchema.parse(valid);

  assert.equal(parsed.name, "FreshCart Test", "the name is trimmed");
  assert.equal(
    parsed.details,
    "12 Checkout Street",
    "the street address is trimmed",
  );
  assert.equal(parsed.phone, "01012345678", "the phone is trimmed");
  assert.equal(parsed.city, "Cairo", "the city is trimmed");
}

{
  const parsed = addressInputSchema.parse({
    ...valid,
    name: "   ",
  });

  assert.equal(
    Object.hasOwn(parsed, "name"),
    false,
    "a blank optional name is omitted rather than stored",
  );
}

{
  const parsed = addressInputSchema.parse({
    details: "12 Checkout Street",
    phone: "01012345678",
    city: "Cairo",
  });

  assert.equal(
    Object.hasOwn(parsed, "name"),
    false,
    "the optional name may be omitted",
  );
}

for (const [label, body] of [
  ["an empty body", {}],
  ["a missing street address", { phone: "01012345678", city: "Cairo" }],
  [
    "a street address shorter than five characters",
    { details: "abcd", phone: "01012345678", city: "Cairo" },
  ],
  [
    "a city shorter than two characters",
    { details: "12 Checkout Street", phone: "01012345678", city: "C" },
  ],
  [
    "a non-numeric phone",
    { details: "12 Checkout Street", phone: "not-a-phone", city: "Cairo" },
  ],
  [
    "a phone that is too short",
    { details: "12 Checkout Street", phone: "12345", city: "Cairo" },
  ],
  [
    "a street address over 200 characters",
    {
      details: "x".repeat(201),
      phone: "01012345678",
      city: "Cairo",
    },
  ],
  [
    "a city over 60 characters",
    {
      details: "12 Checkout Street",
      phone: "01012345678",
      city: "x".repeat(61),
    },
  ],
  [
    "a name over 60 characters",
    {
      name: "x".repeat(61),
      details: "12 Checkout Street",
      phone: "01012345678",
      city: "Cairo",
    },
  ],
]) {
  assert.equal(
    addressInputSchema.safeParse(body).success,
    false,
    `${label} is rejected`,
  );
  assert.equal(
    addressFormSchema.safeParse(body).success,
    false,
    `${label} is rejected by the client form schema`,
  );
}

for (const phone of ["+20 1012345678", "010-1234-5678", "01012345678"]) {
  assert.equal(
    addressInputSchema.safeParse({
      details: "12 Checkout Street",
      phone,
      city: "Cairo",
    }).success,
    true,
    `${phone} is an accepted phone format`,
  );
}

const ADDRESS_ID = "0123456789abcdef01234567";

assert.equal(
  parseAddressId(ADDRESS_ID),
  ADDRESS_ID,
  "a 24-hex ObjectId is accepted",
);
assert.equal(
  parseAddressId("ABCDEF0123456789ABCDEF01"),
  "ABCDEF0123456789ABCDEF01",
  "ObjectId parsing is case-insensitive",
);

for (const [label, value] of [
  ["a short id", "0123456789abcdef0123456"],
  ["a long id", "0123456789abcdef012345678"],
  ["a non-hex id", "zzzzzzzzzzzzzzzzzzzzzzzz"],
  ["a path-like id", "../../etc/passwd"],
  ["an empty id", ""],
]) {
  assert.equal(parseAddressId(value), null, `${label} is rejected`);
}

console.log("\nAll address-book validation checks passed.");
