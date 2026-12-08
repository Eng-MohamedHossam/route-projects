import assert from "node:assert/strict";

import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./.tmp/auth.js";

/**
 * Pure authentication validation. These are the BFF gates that run before any
 * upstream signup, reset, or password-change request.
 */

console.log("\nAuthentication validation");

const base = {
  name: "FreshCart Test User",
  email: "freshcart.validation@example.com",
  phone: "01012345678",
  password: "StrongPass1!",
  rePassword: "StrongPass1!",
};

function register(overrides = {}) {
  return registerSchema.safeParse({ ...base, ...overrides });
}

function issuesFor(result, field) {
  assert.equal(result.success, false, "the input is rejected");
  return result.error.issues
    .filter((issue) => issue.path[0] === field)
    .map((issue) => issue.message);
}

assert.equal(register().success, true, "a valid registration passes");

console.log("\nRegistration phone");
for (const phone of [
  "0101234567",
  "010123456789",
  "+201012345678",
  "010 1234 5678",
  "010-1234-5678",
  "0101234567a",
  " 01012345678",
  "01012345678 ",
  "٠١٠١٢٣٤٥٦٧٨",
  "",
]) {
  const messages = issuesFor(register({ phone }), "phone");
  assert.deepEqual(
    messages,
    ["Enter an 11-digit phone number."],
    `rejects ${JSON.stringify(phone)}`,
  );
}

console.log("\nPassword classes");
const weakPasswords = [
  ["lowercase1!", "Include at least one uppercase letter."],
  ["UPPERCASE1!", "Include at least one lowercase letter."],
  ["Uppercase!", "Include at least one number."],
  ["Uppercase1", "Include at least one special character."],
  ["Abcdefg1 ", "Include at least one special character."],
  ["Aa1!aaa", "Use at least 8 characters."],
];

for (const [password, expected] of weakPasswords) {
  const messages = issuesFor(
    register({ password, rePassword: password }),
    "password",
  );
  assert(
    messages.includes(expected),
    `${JSON.stringify(password)} reports ${JSON.stringify(expected)}`,
  );
}

const exactly72 = `Aa1!${"a".repeat(68)}`;
assert.equal(exactly72.length, 72, "the boundary password has 72 characters");
assert.equal(
  register({ password: exactly72, rePassword: exactly72 }).success,
  true,
  "72 characters are accepted when every class is present",
);

const tooLong = `${exactly72}a`;
const tooLongMessages = issuesFor(
  register({ password: tooLong, rePassword: tooLong }),
  "password",
);
assert(
  tooLongMessages.includes("Use 72 characters or fewer."),
  "73 characters are rejected",
);

console.log("\nPassword confirmation and other new-password flows");
{
  const mismatch = register({ rePassword: "StrongPass1?" });
  assert.equal(mismatch.success, false, "a mismatched confirmation is rejected");
  assert(
    mismatch.error.issues.some((issue) => issue.path[0] === "rePassword"),
    "the confirmation field is highlighted",
  );

  const reset = resetPasswordSchema.safeParse({
    email: base.email,
    newPassword: "weakpass",
  });
  const resetMessages = issuesFor(reset, "newPassword");
  assert(
    resetMessages.includes("Include at least one uppercase letter."),
    "reset passwords use the same class rules",
  );

  const change = changePasswordSchema.safeParse({
    currentPassword: "whatever",
    password: "weakpass",
    rePassword: "weakpass",
  });
  const changeMessages = issuesFor(change, "password");
  assert(
    changeMessages.includes("Include at least one uppercase letter."),
    "changed passwords use the same class rules",
  );
}

console.log("\nLogin stays compatible with older passwords");
{
  const result = loginSchema.safeParse({
    email: base.email,
    password: "oldpassword",
  });
  assert.equal(
    result.success,
    true,
    "login does not apply the new-password complexity rules",
  );
}

console.log("\nAuthentication validation tests passed.");
