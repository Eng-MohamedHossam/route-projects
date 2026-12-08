/**
 * Types derived from the live Route E-Commerce API responses.
 * See API_MAP.md for the audited shapes. No invented fields.
 */

import type {
  CheckoutConfirmationState,
  CheckoutEvaluationReason,
  CheckoutMarker,
} from "@/lib/orders/checkout";

/* -------------------------------------------------------------------------- */
/* Envelopes                                                                  */
/* -------------------------------------------------------------------------- */

export interface ApiPaginationMetadata {
  currentPage: number;
  numberOfPages: number;
  limit: number;
  nextPage?: number;
  prevPage?: number;
}

export interface ApiListResponse<T> {
  results: number;
  metadata?: ApiPaginationMetadata;
  data: T[];
}

export interface ApiDataResponse<T> {
  data: T;
}

export interface ApiMessageResponse {
  status?: "success" | "fail";
  statusMsg?: "success" | "fail";
  message: string;
}

export interface ApiValidationErrorBody {
  message: "fail";
  errors: {
    value?: unknown;
    msg: string;
    param: string;
    location: string;
  };
}

export interface ApiErrorBody {
  status?: "fail";
  statusMsg?: "fail";
  message: string;
  errors?: ApiValidationErrorBody["errors"];
}

/* -------------------------------------------------------------------------- */
/* Catalogue                                                                  */
/* -------------------------------------------------------------------------- */

export interface Category {
  _id: string;
  name: string;
  slug: string;
  image: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Subcategory {
  _id: string;
  name: string;
  slug: string;
  category: string | Pick<Category, "_id" | "name" | "slug">;
  createdAt?: string;
  updatedAt?: string;
}

export interface Brand {
  _id: string;
  name: string;
  slug: string;
  image: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  sold: number;
  images: string[];
  subcategory: Subcategory[];
  ratingsQuantity: number;
  _id: string;
  title: string;
  slug: string;
  description: string;
  quantity: number;
  price: number;
  imageCover: string;
  category: Category;
  brand: Brand;
  ratingsAverage: number;
  createdAt: string;
  updatedAt: string;
  __v?: number;
  id: string;
}

export interface PopulatedReview {
  _id: string;
  review: string;
  rating: number;
  product: string;
  user: {
    _id: string;
    name: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ProductDetail extends Product {
  reviews: PopulatedReview[];
}

export interface Review {
  _id: string;
  review: string;
  rating: number;
  product: string;
  user: string | { _id: string; name: string };
  createdAt: string;
  updatedAt: string;
  __v?: number;
}

/* -------------------------------------------------------------------------- */
/* Auth and session                                                           */
/* -------------------------------------------------------------------------- */

export type UserRole = "user" | "admin" | "manager" | string;

export interface AuthUser {
  _id?: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
}

export interface AuthResponse {
  message: string;
  user: AuthUser;
  token: string;
}

export interface VerifyTokenResponse {
  message: string;
  decoded: {
    id: string;
    name?: string;
    /**
     * Not every upstream token carries a role (notably `changeMyPassword`).
     * Consumers must fall back to least privilege ("user").
     */
    role?: UserRole;
    iat: number;
    exp: number;
  };
}

/**
 * Session user exposed to the app.
 *
 * `id` and `role` always come from a verified JWT and are the only fields used
 * for authorization. `name`, `email`, and `phone` may be restored from the
 * ID-matched HttpOnly display hint; a hint can change display text but never
 * identity, role, or permissions.
 */
export interface SessionUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: UserRole;
}

/* -------------------------------------------------------------------------- */
/* Cart                                                                       */
/* -------------------------------------------------------------------------- */

export interface CartProduct {
  subcategory: Subcategory[];
  _id: string;
  title: string;
  slug?: string;
  quantity: number;
  imageCover: string;
  category: Category;
  brand: Brand;
  ratingsAverage: number;
  ratingsQuantity?: number;
  id: string;
}

export interface CartItem {
  count: number;
  _id: string;
  product: CartProduct;
  price: number;
}

export interface Cart {
  _id: string | null;
  cartOwner?: string;
  products: CartItem[];
  createdAt?: string;
  updatedAt?: string;
  __v?: number;
  totalCartPrice: number;
}

export interface CartResponse {
  status: "success";
  message: string;
  numOfCartItems: number;
  cartId: string | null;
  data: Cart;
}

/* -------------------------------------------------------------------------- */
/* Wishlist and addresses                                                     */
/* -------------------------------------------------------------------------- */

export interface WishlistResponse {
  status: "success";
  count: number;
  data: Product[];
}

/**
 * Verified mutation shape. Unlike `WishlistResponse`, add/remove return only the
 * resulting product IDs and omit `count`. The client reconciles product objects
 * from a follow-up GET / query invalidation.
 */
export interface WishlistMutationResponse {
  status: "success";
  message: string;
  data: string[];
}

export interface Address {
  _id: string;
  /** Optional because the upstream may omit a blank name. */
  name?: string;
  details: string;
  phone: string;
  city: string;
}

export interface AddressesResponse {
  results: number;
  status: "success";
  data: Address[];
}

/**
 * Add/remove responses return the full updated address list, not just the
 * changed entry, and omit the `results` count used by the GET envelope.
 */
export interface AddressMutationResponse {
  status: "success";
  message: string;
  data: Address[];
}

/* -------------------------------------------------------------------------- */
/* Orders and payments                                                        */
/* -------------------------------------------------------------------------- */

export interface ShippingAddress {
  name?: string;
  details: string;
  phone: string;
  city: string;
  postalCode?: string;
}

export type PaymentMethodType = "cash" | "card";

export interface OrderItem {
  count: number;
  _id: string;
  product: CartProduct;
  price: number;
}

export interface OrderUser {
  _id: string;
  name: string;
  email: string;
  phone?: string;
}

export interface Order {
  shippingAddress: ShippingAddress;
  taxPrice: number;
  shippingPrice: number;
  totalOrderPrice: number;
  paymentMethodType: PaymentMethodType;
  isPaid: boolean;
  isDelivered: boolean;
  _id: string;
  user: OrderUser;
  cartItems: OrderItem[];
  createdAt: string;
  updatedAt: string;
  id?: number | string;
}

export interface OrderPricing {
  cartPrice: number;
  taxPrice: number;
  shippingPrice: number;
  totalOrderPrice: number;
}

export interface CashOrderResponse {
  status: "success";
  message: string;
  user: OrderUser;
  pricing: OrderPricing;
  data: Order;
}

export interface CheckoutSessionResponse {
  status: "success";
  session: {
    url: string;
    success_url: string;
    cancel_url: string;
  };
}

/* -------------------------------------------------------------------------- */
/* Checkout BFF                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Server-issued checkout envelope returned after a Stripe Checkout session is
 * created. It contains no session URL or session id, so it is safe to keep in
 * tab-scoped storage.
 */
export interface CheckoutSessionBffResponse {
  url: string;
  marker: CheckoutMarker;
}

/** Server-verified ownership of the tab-scoped checkout marker. */
export type CheckoutMarkerStatus =
  | "none"
  | "valid"
  | "invalid"
  | "unavailable";

export interface CheckoutMarkerStatusBffResponse {
  status: CheckoutMarkerStatus;
}

export interface CashCheckoutBffResponse {
  order: Order;
}

export interface OrdersBffResponse {
  orders: Order[];
}

/* -------------------------------------------------------------------------- */
/* Checkout confirmation (BFF, server-evaluated)                              */
/* -------------------------------------------------------------------------- */

export interface CheckoutConfirmationEvaluation {
  state: CheckoutConfirmationState;
  reason: CheckoutEvaluationReason;
  matchedOrderId: string | null;
  allTrusted: boolean;
  pollUntil: number | null;
  shouldPoll: boolean;
}

export interface CheckoutConfirmationBffResponse {
  evaluation: CheckoutConfirmationEvaluation;
  matchedOrder: Order | null;
  candidates: Order[];
}

/* -------------------------------------------------------------------------- */
/* Catalogue query (BFF)                                                      */
/* -------------------------------------------------------------------------- */

export type CatalogSort =
  | "price"
  | "-price"
  | "title"
  | "-title"
  | "-sold"
  | "sold"
  | "-ratingsAverage"
  | "ratingsAverage"
  | "-createdAt"
  | "createdAt";

export interface CatalogQuery {
  keyword?: string;
  category?: string;
  categories?: string[];
  subcategory?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sort?: CatalogSort;
  page?: number;
  limit?: number;
}

export interface CatalogQueryResult {
  results: number;
  metadata: ApiPaginationMetadata;
  data: Product[];
}
