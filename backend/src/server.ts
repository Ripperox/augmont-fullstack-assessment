import express from 'express';
import cors from 'cors';
import * as dotenv from 'dotenv';
import db from './db/knexfile';
import { authRouter } from './routes/auth.routes';
import { categoriesRouter } from './routes/categories.routes';
import { productsRouter } from './routes/products.routes'
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/products', productsRouter);

app.get('/api/health', async (_req, res) => {
    try {
        await db.raw('select 1');
        res.json({ status: 'ok', db: 'connected' });
    } catch {
        res.status(500).json({ status: 'error', db: 'down' });
    }
});

app.use((err: any, _req: any, res: any, _next: any) => {
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
});


const port = Number(process.env.PORT) || 4000;
// Don't bind a port under tests — supertest drives the app in-process.
if (process.env.NODE_ENV !== 'test') {
    app.listen(port, () => console.log(`API running on http://localhost:${port}`));
}

export default app;
