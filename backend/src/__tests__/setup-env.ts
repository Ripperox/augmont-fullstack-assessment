// Runs before the app is imported. Point the DB at a separate test database and
// mark the environment as "test" so server.ts does not bind a port.
// dotenv (called inside knexfile.ts) does not override already-set vars, so these win.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://localhost:5432/augmont_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';
