# Design notes

This document explains the main design decisions and the reasoning behind them.

## Data model

Three tables (see `backend/src/migrations`):

- **users** — `id`, `email` (unique), `password_hash`, timestamps
- **categories** — `id`, `unique_id` (UUID, auto), `name`, timestamps
- **products** — `id`, `unique_id` (UUID, auto), `name`, `image`, `price` (decimal),
  `category_id` (FK → categories), timestamps

`unique_id` uses PostgreSQL `gen_random_uuid()` (from the `pgcrypto` extension) so every
row gets a stable public identifier separate from the sequential integer `id`.

`price` is `decimal(12,2)`, not a float — money must not accumulate binary rounding
errors.

The `products.category_id` foreign key is declared `ON DELETE CASCADE`, so deleting a
category removes its products in one operation rather than leaving orphaned rows.
Indexes exist on `category_id`, `price`, and `name` to support filtering, sorting, and
searching.

## Authentication

- Passwords are hashed with **bcrypt** (cost 10), never stored in plain text. The spec
  says "encrypted password"; bcrypt hashing is the correct approach for passwords —
  it is one-way and salted, so a database leak does not expose the passwords.
- On register/login the API returns a **JWT** carrying the user id. It is stateless: the
  server does not keep sessions, it just verifies the signature on each request.
  `requireAuth` middleware guards every write endpoint.
- Trade-off: JWTs can't be revoked before they expire (7 days here). For this scope
  that's acceptable; a production system might use short-lived tokens plus refresh.

## Bulk upload — avoiding 504s

A naive implementation reads the whole CSV into memory and inserts row by row, which
times out on large files. Instead the endpoint:

1. **Streams** the file through `csv-parse` (an async iterator) — memory stays flat
   regardless of file size.
2. Accumulates rows into **batches of 500** and inserts each batch as one multi-row
   `INSERT`, which is far fewer round-trips than one insert per row.
3. Validates each row and skips invalid ones (missing name, blank/invalid price, missing
   category), returning `{ inserted, skipped }`.

Because nothing is buffered fully and inserts are batched, the request completes well
within the timeout window even for large files.

## Report generation — avoiding timeouts

Same principle in the other direction. Instead of loading every product into memory and
then serialising, the report endpoint opens a **database cursor** (Knex `.stream()`,
backed by `pg-query-stream`) and pipes rows straight to the HTTP response:

- **CSV:** DB stream → `csv-stringify` → response.
- **XLSX:** ExcelJS streaming `WorkbookWriter`, committing each row as it arrives.

Rows are written to the client as they are read from the database, so memory use is
constant and the connection stays active — no timeout on large exports.

## Product list API

- **Server-side pagination** with `LIMIT`/`OFFSET`; the response includes `total` and
  `totalPages` so the UI can render "page X of Y".
- **Sorting** is restricted to a **whitelist** (`price` or `created_at`) and the order to
  `asc`/`desc`. The sort column is never taken raw from the query string — that would be
  a SQL-injection vector through `ORDER BY`.
- **Search** matches product name OR category name using `ILIKE` (case-insensitive) over
  the joined tables.

## Frontend

- **Standalone components** (no NgModules) with Angular signals for local state.
- An **HTTP interceptor** attaches the JWT to every outgoing request, so individual
  services don't each have to remember to add the header.
- A **route guard** keeps unauthenticated users off the app pages and redirects to login.
- The report download uses `HttpClient` with `responseType: 'blob'` (not a plain anchor
  link) because the endpoint needs the `Authorization` header — a link can't send it.

## Testing

The backend has a Jest + Supertest integration suite (`backend/src/__tests__`) that runs
the real routes against a **separate** `augmont_test` database — so tests never touch
development data. It covers auth (including the 401/409 paths), category and product
CRUD, the foreign-key rejection, the list API's pagination/sort/search, bulk upload
(valid rows in, bad rows skipped, category resolved by name), and both report formats.
`npm test` migrates the test database first, then runs the suite.

## What I'd add with more time

- Frontend unit tests (the backend is covered; the UI isn't yet).
- A dedicated single-purpose users admin screen (current scope only needs auth).
- Keyset pagination instead of `OFFSET` if the product table grew very large.
