import request from 'supertest';
import app from '../server';
import db from '../db/knexfile';

let token: string;
let goldId: number;
let silverId: number;

const auth = () => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  // Start from a clean, known state in the test database.
  await db.raw('TRUNCATE products, categories, users RESTART IDENTITY CASCADE');

  const reg = await request(app)
    .post('/api/auth/register')
    .send({ email: 'tester@example.com', password: 'secret123' });
  token = reg.body.token;

  const gold = await request(app).post('/api/categories').set(auth()).send({ name: 'Gold' });
  goldId = gold.body.id;
  const silver = await request(app).post('/api/categories').set(auth()).send({ name: 'Silver' });
  silverId = silver.body.id;
});

afterAll(async () => {
  await db.destroy();
});

describe('health', () => {
  it('reports ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

describe('auth', () => {
  it('registers a user and returns a token', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'newuser@example.com', password: 'secret123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
  });

  it('rejects a duplicate email', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'newuser@example.com', password: 'secret123' });
    expect(res.status).toBe(409);
  });

  it('logs in with correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'newuser@example.com', password: 'secret123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  it('rejects a wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'newuser@example.com', password: 'wrongpass' });
    expect(res.status).toBe(401);
  });
});

describe('categories', () => {
  it('requires auth to create', async () => {
    const res = await request(app).post('/api/categories').send({ name: 'NoAuth' });
    expect(res.status).toBe(401);
  });

  it('creates a category with an auto UUID', async () => {
    const res = await request(app).post('/api/categories').set(auth()).send({ name: 'TempCat' });
    expect(res.status).toBe(201);
    expect(res.body.unique_id).toMatch(/[0-9a-f-]{36}/);
  });

  it('lists categories', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThanOrEqual(2);
  });
});

describe('product CRUD', () => {
  let productId: number;

  it('rejects create without a token', async () => {
    const res = await request(app)
      .post('/api/products')
      .send({ name: 'X', price: 1, category_id: goldId });
    expect(res.status).toBe(401);
  });

  it('rejects a non-existent category (foreign key)', async () => {
    const res = await request(app)
      .post('/api/products')
      .set(auth())
      .send({ name: 'X', price: 1, category_id: 999999 });
    expect(res.status).toBe(400);
  });

  it('creates a product', async () => {
    const res = await request(app)
      .post('/api/products')
      .set(auth())
      .send({ name: 'Gold Coin', price: 6800, category_id: goldId });
    expect(res.status).toBe(201);
    productId = res.body.id;
  });

  it('fetches a single product with its category name', async () => {
    const res = await request(app).get(`/api/products/${productId}`);
    expect(res.status).toBe(200);
    expect(res.body.category_name).toBe('Gold');
  });

  it('updates a product', async () => {
    const res = await request(app)
      .put(`/api/products/${productId}`)
      .set(auth())
      .send({ name: 'Gold Coin 1g', price: 6900, category_id: goldId });
    expect(res.status).toBe(200);
    expect(Number(res.body.price)).toBe(6900);
  });

  it('deletes a product', async () => {
    const res = await request(app).delete(`/api/products/${productId}`).set(auth());
    expect(res.status).toBe(204);
  });
});

describe('product list (pagination / sort / search)', () => {
  beforeAll(async () => {
    await db.raw('TRUNCATE products RESTART IDENTITY CASCADE');
    const seed = [
      { name: 'Gold Coin', price: 6800, category_id: goldId },
      { name: 'Gold Bar', price: 67000, category_id: goldId },
      { name: 'Silver Coin', price: 950, category_id: silverId },
    ];
    for (const p of seed) {
      await request(app).post('/api/products').set(auth()).send(p);
    }
  });

  it('paginates', async () => {
    const res = await request(app).get('/api/products?page=1&limit=2');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(2);
    expect(res.body.total).toBe(3);
    expect(res.body.totalPages).toBe(2);
  });

  it('sorts by price ascending', async () => {
    const res = await request(app).get('/api/products?sort=price&order=asc&limit=100');
    const prices = res.body.data.map((p: any) => Number(p.price));
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it('sorts by price descending', async () => {
    const res = await request(app).get('/api/products?sort=price&order=desc&limit=100');
    const prices = res.body.data.map((p: any) => Number(p.price));
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
  });

  it('searches by category name', async () => {
    const res = await request(app).get('/api/products?search=Silver');
    expect(res.body.total).toBeGreaterThanOrEqual(1);
    expect(
      res.body.data.every(
        (p: any) => p.category_name === 'Silver' || /silver/i.test(p.name),
      ),
    ).toBe(true);
  });

  it('searches by product name', async () => {
    const res = await request(app).get('/api/products?search=Bar');
    expect(res.body.data.some((p: any) => p.name === 'Gold Bar')).toBe(true);
  });
});

describe('bulk upload', () => {
  it('inserts valid rows, resolves category by name, skips bad rows', async () => {
    const csv =
      'name,price,category,image\n' +
      'Bulk A,10,Gold,\n' +
      'Bulk B,20,Silver,\n' +
      'Bad Row,,Gold,\n'; // blank price -> skipped
    const res = await request(app)
      .post('/api/products/bulk-upload')
      .set(auth())
      .attach('file', Buffer.from(csv), 'products.csv');
    expect(res.status).toBe(200);
    expect(res.body.inserted).toBe(2);
    expect(res.body.skipped).toBe(1);
  });
});

describe('reports', () => {
  it('downloads a CSV report', async () => {
    const res = await request(app).get('/api/products/report?format=csv').set(auth());
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('csv');
    expect(res.text).toContain('name');
  });

  it('downloads an XLSX report', async () => {
    const res = await request(app).get('/api/products/report?format=xlsx').set(auth());
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheet');
  });
});
