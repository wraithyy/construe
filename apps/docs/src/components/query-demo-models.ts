import type { QueryModel } from "@construe/query";

/**
 * Demo query domains for the docs Query Playground island.
 *
 * MIRRORS apps/playground/src/query-models.ts — duplicated here so the docs
 * site builds as a self-contained static bundle without reaching into the
 * playground app. Keep the two in rough sync when adding domains.
 *
 * `schema` is intentionally omitted on every model — the query resolver
 * whitelist-validates filters/sort against the field metadata (type, operators,
 * enumValues), so no Zod schema is needed for safety.
 */
export interface QueryDomain {
  dataset: Record<string, unknown>[];
  examples: string[];
  model: QueryModel;
}

const productsModel: QueryModel = {
  id: "products",
  label: "E-shop",
  description: "Product catalogue for an online store",
  useCases: ["filter and sort products by brand, category, price, and rating"],
  rules: [],
  fields: [
    { id: "name", type: "string", description: "Product display name" },
    {
      id: "brand",
      type: "enum",
      enumValues: ["nike", "adidas", "puma", "apple", "samsung"],
      description: "Manufacturer brand",
    },
    {
      id: "category",
      type: "enum",
      enumValues: ["shoes", "electronics", "apparel"],
      description: "Product category",
    },
    { id: "price", type: "number", description: "Price in USD" },
    {
      id: "inStock",
      type: "boolean",
      description: "Whether the item is available",
    },
    {
      id: "rating",
      type: "number",
      description: "Average customer rating, 0-5",
    },
  ],
};

const productsData: Record<string, unknown>[] = [
  {
    name: "Nike Air Zoom",
    brand: "nike",
    category: "shoes",
    price: 89,
    inStock: true,
    rating: 4.6,
  },
  {
    name: "Nike Pegasus",
    brand: "nike",
    category: "shoes",
    price: 129,
    inStock: false,
    rating: 4.8,
  },
  {
    name: "Adidas Ultraboost",
    brand: "adidas",
    category: "shoes",
    price: 95,
    inStock: true,
    rating: 4.7,
  },
  {
    name: "Adidas Samba",
    brand: "adidas",
    category: "shoes",
    price: 75,
    inStock: true,
    rating: 4.4,
  },
  {
    name: "Puma Suede",
    brand: "puma",
    category: "shoes",
    price: 65,
    inStock: true,
    rating: 4.2,
  },
  {
    name: "Apple iPhone 15",
    brand: "apple",
    category: "electronics",
    price: 999,
    inStock: true,
    rating: 4.9,
  },
  {
    name: "Apple AirPods Pro",
    brand: "apple",
    category: "electronics",
    price: 249,
    inStock: false,
    rating: 4.5,
  },
  {
    name: "Samsung Galaxy S24",
    brand: "samsung",
    category: "electronics",
    price: 899,
    inStock: true,
    rating: 4.6,
  },
  {
    name: "Samsung Buds",
    brand: "samsung",
    category: "electronics",
    price: 149,
    inStock: true,
    rating: 4.1,
  },
  {
    name: "Nike Dri-FIT Tee",
    brand: "nike",
    category: "apparel",
    price: 35,
    inStock: true,
    rating: 4.3,
  },
  {
    name: "Adidas Hoodie",
    brand: "adidas",
    category: "apparel",
    price: 60,
    inStock: false,
    rating: 4.0,
  },
  {
    name: "Puma Track Jacket",
    brand: "puma",
    category: "apparel",
    price: 80,
    inStock: true,
    rating: 3.9,
  },
];

const realEstateModel: QueryModel = {
  id: "listings",
  label: "Real estate",
  description: "Property listings for sale or rent",
  useCases: [
    "filter and sort property listings by city, size, price, and amenities",
  ],
  rules: [],
  fields: [
    { id: "title", type: "string", description: "Listing title" },
    {
      id: "city",
      type: "enum",
      enumValues: ["prague", "brno", "ostrava"],
      description: "City the property is in",
    },
    { id: "rooms", type: "number", description: "Number of rooms" },
    { id: "price", type: "number", description: "Monthly rent / price in CZK" },
    {
      id: "balcony",
      type: "boolean",
      description: "Whether the property has a balcony",
    },
    {
      id: "type",
      type: "enum",
      enumValues: ["flat", "house"],
      description: "Property type",
    },
  ],
};

const realEstateData: Record<string, unknown>[] = [
  {
    title: "Cozy flat near center",
    city: "prague",
    rooms: 2,
    price: 16_000,
    balcony: false,
    type: "flat",
  },
  {
    title: "Spacious 3+kk",
    city: "prague",
    rooms: 3,
    price: 17_500,
    balcony: true,
    type: "flat",
  },
  {
    title: "Family flat with balcony",
    city: "prague",
    rooms: 3,
    price: 19_000,
    balcony: true,
    type: "flat",
  },
  {
    title: "Studio downtown",
    city: "prague",
    rooms: 1,
    price: 12_000,
    balcony: false,
    type: "flat",
  },
  {
    title: "Brno garden house",
    city: "brno",
    rooms: 5,
    price: 28_000,
    balcony: true,
    type: "house",
  },
  {
    title: "Brno modern flat",
    city: "brno",
    rooms: 2,
    price: 14_000,
    balcony: true,
    type: "flat",
  },
  {
    title: "Brno loft",
    city: "brno",
    rooms: 3,
    price: 21_000,
    balcony: false,
    type: "flat",
  },
  {
    title: "Ostrava terraced house",
    city: "ostrava",
    rooms: 4,
    price: 18_000,
    balcony: true,
    type: "house",
  },
  {
    title: "Ostrava budget flat",
    city: "ostrava",
    rooms: 2,
    price: 9000,
    balcony: false,
    type: "flat",
  },
  {
    title: "Ostrava family house",
    city: "ostrava",
    rooms: 5,
    price: 24_000,
    balcony: true,
    type: "house",
  },
];

const leadsModel: QueryModel = {
  id: "leads",
  label: "CRM leads",
  description: "Sales pipeline leads for a B2B SaaS",
  useCases: [
    "filter and sort leads by country, status, MRR, and recency of contact",
  ],
  rules: [],
  fields: [
    { id: "company", type: "string", description: "Company name" },
    {
      id: "country",
      type: "enum",
      enumValues: ["de", "fr", "cz", "us"],
      description: "Country code",
    },
    {
      id: "status",
      type: "enum",
      enumValues: ["new", "qualified", "enterprise", "churned"],
      description: "Pipeline stage",
    },
    {
      id: "mrr",
      type: "number",
      description: "Monthly recurring revenue in USD",
    },
    {
      id: "lastContactDays",
      type: "number",
      description: "Days since last contact",
    },
  ],
};

const leadsData: Record<string, unknown>[] = [
  {
    company: "Bayer Cloud",
    country: "de",
    status: "enterprise",
    mrr: 8200,
    lastContactDays: 3,
  },
  {
    company: "Siemens Bits",
    country: "de",
    status: "qualified",
    mrr: 4500,
    lastContactDays: 12,
  },
  {
    company: "Munich Data",
    country: "de",
    status: "enterprise",
    mrr: 6100,
    lastContactDays: 7,
  },
  {
    company: "Paris Analytics",
    country: "fr",
    status: "new",
    mrr: 1200,
    lastContactDays: 1,
  },
  {
    company: "Lyon Systems",
    country: "fr",
    status: "qualified",
    mrr: 3300,
    lastContactDays: 20,
  },
  {
    company: "Prague Soft",
    country: "cz",
    status: "new",
    mrr: 900,
    lastContactDays: 5,
  },
  {
    company: "Brno Dev",
    country: "cz",
    status: "churned",
    mrr: 0,
    lastContactDays: 90,
  },
  {
    company: "Austin Tech",
    country: "us",
    status: "enterprise",
    mrr: 11_000,
    lastContactDays: 2,
  },
  {
    company: "Denver SaaS",
    country: "us",
    status: "qualified",
    mrr: 5400,
    lastContactDays: 30,
  },
  {
    company: "Seattle Apps",
    country: "us",
    status: "new",
    mrr: 1500,
    lastContactDays: 8,
  },
];

const logsModel: QueryModel = {
  id: "logs",
  label: "Logs",
  description: "Structured application log events",
  useCases: [
    "filter and sort log events by level, service, status code, and latency",
  ],
  rules: [],
  fields: [
    { id: "message", type: "string", description: "Log message" },
    {
      id: "level",
      type: "enum",
      enumValues: ["info", "warn", "error"],
      description: "Log severity level",
    },
    {
      id: "service",
      type: "enum",
      enumValues: ["payments", "auth", "search"],
      description: "Originating service",
    },
    { id: "statusCode", type: "number", description: "HTTP status code" },
    {
      id: "latencyMs",
      type: "number",
      description: "Request latency in milliseconds",
    },
  ],
};

const logsData: Record<string, unknown>[] = [
  {
    message: "charge ok",
    level: "info",
    service: "payments",
    statusCode: 200,
    latencyMs: 120,
  },
  {
    message: "gateway timeout",
    level: "error",
    service: "payments",
    statusCode: 504,
    latencyMs: 2400,
  },
  {
    message: "card declined",
    level: "warn",
    service: "payments",
    statusCode: 402,
    latencyMs: 300,
  },
  {
    message: "refund failed",
    level: "error",
    service: "payments",
    statusCode: 500,
    latencyMs: 2100,
  },
  {
    message: "login ok",
    level: "info",
    service: "auth",
    statusCode: 200,
    latencyMs: 80,
  },
  {
    message: "token expired",
    level: "warn",
    service: "auth",
    statusCode: 401,
    latencyMs: 60,
  },
  {
    message: "auth crash",
    level: "error",
    service: "auth",
    statusCode: 500,
    latencyMs: 950,
  },
  {
    message: "search ok",
    level: "info",
    service: "search",
    statusCode: 200,
    latencyMs: 210,
  },
  {
    message: "slow query",
    level: "warn",
    service: "search",
    statusCode: 200,
    latencyMs: 1800,
  },
  {
    message: "index error",
    level: "error",
    service: "search",
    statusCode: 503,
    latencyMs: 3200,
  },
  {
    message: "search ok 2",
    level: "info",
    service: "search",
    statusCode: 200,
    latencyMs: 190,
  },
  {
    message: "payments healthy",
    level: "info",
    service: "payments",
    statusCode: 200,
    latencyMs: 110,
  },
];

export const QUERY_DOMAINS: QueryDomain[] = [
  {
    model: productsModel,
    dataset: productsData,
    examples: [
      "I want some red shoes, nike or puma probably, and they gotta be in stock",
      "what's the best electronics you have, like over 4 stars",
      "nike shoes under $100 in stock",
      "top rated electronics over 4 stars",
      "cheapest adidas shoes",
      "samsung electronics in stock",
    ],
  },
  {
    model: realEstateModel,
    dataset: realEstateData,
    examples: [
      "looking for a flat in prague, 3 rooms, with a balcony, under 18000 if possible",
      "any houses in brno? cheapest first please",
      "3 room flats in prague under 18000 with balcony",
      "houses in brno",
      "cheapest flats in ostrava",
      "flats with balcony over 2 rooms",
    ],
  },
  {
    model: leadsModel,
    dataset: leadsData,
    examples: [
      "show me the enterprise leads paying more than 5000 a month, highest mrr on top",
      "who are the new leads we got in the us lately",
      "enterprise leads from germany with mrr over 5000",
      "new leads from the us",
      "qualified leads with mrr over 3000",
      "leads sorted by highest mrr",
    ],
  },
  {
    model: logsModel,
    dataset: logsData,
    examples: [
      "why is payments so slow, give me the 5xx stuff slower than 2000ms",
      "is something going wrong on search? just the errors",
      "5xx errors on payments slower than 2000ms",
      "errors on search",
      "warn level over 1000ms",
      "payments slower than 2000ms",
    ],
  },
];
