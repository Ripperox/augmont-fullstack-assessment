# Augmont Full Stack Assignment

A small product-management application: a Node/Express + PostgreSQL REST API and an
Angular front end. Authenticated users can manage categories and products, bulk-upload
products from a CSV, and download product reports as CSV or XLSX.

## Tech stack

- **Backend:** Node.js, Express, TypeScript (run with `tsx`), Knex query builder
- **Database:** PostgreSQL
- **Auth:** JWT (tokens signed on login/register), passwords hashed with bcrypt
- **Frontend:** Angular (standalone components)

## Project layout

```
augmont-assessment/
├── backend/            Express + PostgreSQL API
│   ├── src/
│   │   ├── db/         Knex connection + migration runner
│   │   ├── migrations/ schema (users, categories, products)
│   │   ├── middleware/ requireAuth (JWT)
│   │   ├── routes/     auth, categories, products
│   │   └── server.ts   app entry
│   └── .env.example
├── frontend/           Angular app
│   └── src/app/
│       ├── services/   auth, product, category + HTTP interceptor + route guard
│       └── features/   login, products, product-form, categories
└── postman_collection.json
```

## Prerequisites

- Node.js 20+
- PostgreSQL 14+ running locally

## Setup — backend

```bash
cd backend
cp .env.example .env          # then edit DATABASE_URL / JWT_SECRET
createdb augmont              # create the database
npm install
npm run migrate               # create tables
npm run dev                   # starts on http://localhost:4000
```

The migration enables the `pgcrypto` extension (used for `gen_random_uuid()`), then
creates the `users`, `categories`, and `products` tables.

## Setup — frontend

```bash
cd frontend
npm install
npm start                     # or: ng serve  -> http://localhost:4200
```

The frontend expects the API at `http://localhost:4000/api` (set in
`src/app/services/auth.service.ts`).

## Running the backend tests

An integration test suite (Jest + Supertest) covers auth, category and product CRUD,
the list API (pagination/sort/search), bulk upload, and report generation. It runs
against a **separate** `augmont_test` database, so it never touches development data.

```bash
cd backend
createdb augmont_test          # one-time
npm test
```

`npm test` migrates the test database automatically (via the `pretest` script) and then
runs the suite (22 tests). Override the database with `TEST_DATABASE_URL` if needed.

## API endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | – | Create a user, returns a JWT |
| POST | `/api/auth/login` | – | Log in, returns a JWT |
| GET | `/api/categories` | – | List categories |
| POST | `/api/categories` | ✓ | Create a category |
| PUT | `/api/categories/:id` | ✓ | Update a category |
| DELETE | `/api/categories/:id` | ✓ | Delete a category (products cascade) |
| GET | `/api/products` | – | List with pagination, sort, search |
| GET | `/api/products/:id` | – | Single product |
| POST | `/api/products` | ✓ | Create a product |
| PUT | `/api/products/:id` | ✓ | Update a product |
| DELETE | `/api/products/:id` | ✓ | Delete a product |
| POST | `/api/products/bulk-upload` | ✓ | Upload a CSV of products |
| GET | `/api/products/report?format=csv\|xlsx` | ✓ | Download a report |

### Product list query parameters

- `page` (default 1), `limit` (default 10, max 100)
- `sort=price` with `order=asc|desc` (defaults to newest first)
- `search` — matches product name **or** category name

### Bulk upload CSV format

Header row required. Columns: `name`, `price`, `image` (optional), and the category as
**either** `category_id` (a numeric id) **or** `category` (a category name, e.g. `Gold`).
Example header: `name,price,category,image`.

A ready-made `sample-products.csv` is included in the repo root (it uses category names
`Gold` and `Silver`, so create those categories first, or the rows report "unknown
category").

Files exported from Excel are handled (the UTF-8 BOM is stripped). Rows with a missing
name, blank/invalid price, or unresolved category are skipped, and the response reports
`{ inserted, skipped, errors }` where `errors` is a short sample of the skip reasons.

## Testing the API

Import `postman_collection.json` into Postman. Run **Login** first — it saves the JWT
to a collection variable, so every other request is authenticated automatically.
