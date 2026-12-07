/**
 * Order ownership checks.
 *
 * The upstream order-detail endpoint does not enforce ownership, so every BFF
 * order read must be checked against the id from the verified session. The pure
 * implementations live in `presentation.ts` so they can be unit-tested without
 * server-only imports; this module keeps the security-focused import path.
 */
export {
  findOwnedOrder,
  getOrderOwnerId,
  isOrderOwnedBy,
} from "./presentation";
