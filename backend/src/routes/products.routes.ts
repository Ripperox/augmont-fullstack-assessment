import multer from 'multer';
import { parse } from 'csv-parse';
import * as fs from 'fs';
import * as os from 'os';
import { stringify } from 'csv-stringify';
import ExcelJS from 'exceljs';
import { Router } from 'express';
import db from '../db/knexfile';
import { requireAuth } from '../middleware/auth';

export const productsRouter = Router();
const upload = multer({ dest: os.tmpdir() });

// Validate incoming product data. Returns an error message, or null if valid.
function validateProduct(body: any): string | null {
    const { name, price, category_id } = body ?? {};
    if (!name) return 'name is required';
    if (price === undefined || isNaN(Number(price)) || Number(price) < 0)
        return 'price must be a non-negative number';
    if (!category_id) return 'category_id is required';
    return null;
}
// POST /api/products/bulk-upload  (auth) — CSV in a "file" field
productsRouter.post('/bulk-upload', requireAuth, upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'CSV file required (form field: file)' });

    const BATCH_SIZE = 500;
    let batch: any[] = [];
    let inserted = 0;
    let skipped = 0;
    const errors: string[] = []; // a small sample of *why* rows were skipped

    // Preload categories once so a row can reference its category by numeric id
    // OR by name (e.g. "Gold"). One in-memory lookup per row — no per-row query.
    const cats = await db('categories').select('id', 'name');
    const idSet = new Set<number>(cats.map((c) => c.id));
    const nameToId = new Map<string, number>(cats.map((c) => [c.name.toLowerCase(), c.id]));

    const note = (why: string) => {
        skipped++;
        if (errors.length < 5) errors.push(why); // cap the sample so the response stays small
    };

    // STREAM the file through the CSV parser — never load the whole thing into memory.
    // bom:true strips the byte-order mark Excel prepends, which would otherwise
    // corrupt the first header name and make every row fail.
    const parser = fs.createReadStream(req.file.path).pipe(
        parse({ columns: true, trim: true, skip_empty_lines: true, bom: true })
    );

    try {
        for await (const row of parser) {
            const name = row.name?.trim();
            const priceRaw = row.price;
            const price = Number(priceRaw);

            // Resolve the category from either a "category_id" or a "category" name.
            let category_id: number | undefined;
            if (row.category_id !== undefined && row.category_id !== '') {
                const cid = Number(row.category_id);
                if (idSet.has(cid)) category_id = cid;
            } else if (row.category) {
                category_id = nameToId.get(String(row.category).trim().toLowerCase());
            }

            // Validate, and record a clear reason when a row is rejected.
            if (!name) { note('missing name'); continue; }
            if (priceRaw === undefined || priceRaw === '' || isNaN(price) || price < 0) {
                note(`invalid price for "${name}"`);
                continue;
            }
            if (!category_id) {
                note(`unknown category for "${name}" (use an existing category_id or category name)`);
                continue;
            }

            batch.push({ name, image: row.image || null, price, category_id });

            if (batch.length >= BATCH_SIZE) {
                await db('products').insert(batch); // one multi-row INSERT
                inserted += batch.length;
                batch = [];
            }
        }
        if (batch.length) {                      // the leftover partial batch
            await db('products').insert(batch);
            inserted += batch.length;
        }
        res.json({ inserted, skipped, errors });
    } catch (e: any) {
        res.status(400).json({ error: 'bulk upload failed', detail: e.message, inserted });
    } finally {
        fs.unlink(req.file.path, () => { });      // always delete the temp file
    }
});

// GET /api/products/report?format=csv|xlsx  (auth) — streamed download
productsRouter.get('/report', requireAuth, async (req, res) => {
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';

    // the same joined query, as a STREAM (a DB cursor, not a full in-memory result)
    const buildStream = () =>
        db('products')
            .join('categories', 'products.category_id', 'categories.id')
            .select(
                'products.id',
                'products.name',
                'products.price',
                { category: 'categories.name' },
                'products.created_at'
            )
            .orderBy('products.id')
            .stream();

    if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="products.csv"');

        const dbStream = buildStream();
        const csv = stringify({ header: true });
        dbStream.on('error', (e) => { console.error(e); res.destroy(); });
        dbStream.pipe(csv).pipe(res);          // DB rows → CSV → download
    } else {
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="products.xlsx"');

        const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res });
        const sheet = workbook.addWorksheet('Products');
        sheet.columns = [
            { header: 'ID', key: 'id', width: 8 },
            { header: 'Name', key: 'name', width: 30 },
            { header: 'Price', key: 'price', width: 12 },
            { header: 'Category', key: 'category', width: 20 },
            { header: 'Created', key: 'created_at', width: 24 },
        ];
        for await (const row of buildStream()) {
            sheet.addRow(row).commit();          // flush each row to the stream
        }
        await sheet.commit();
        await workbook.commit();               // finalize the file
    }
});


// GET /api/products — list with pagination, sort, and search
productsRouter.get('/', async (req, res) => {
    // 1. Read + sanitize the query params
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 10));
    const offset = (page - 1) * limit;
    const search = ((req.query.search as string) || '').trim();

    // 2. WHITELIST the sort column + order — never trust user input in ORDER BY
    const sortColumn = req.query.sort === 'price' ? 'products.price' : 'products.created_at';
    const order = req.query.order === 'asc' ? 'asc' : 'desc';

    // 3. Base query: products joined to their category
    const base = db('products').join('categories', 'products.category_id', 'categories.id');

    // 4. Search matches product name OR category name
    if (search) {
        base.where((qb) => {
            qb.whereILike('products.name', `%${search}%`)
                .orWhereILike('categories.name', `%${search}%`);
        });
    }

    // 5. Total count (on the filtered set) — for "page X of Y"
    const [{ count }] = await base.clone().count({ count: '*' });
    const total = Number(count);

    // 6. The actual page of rows
    const data = await base.clone()
        .select(
            'products.id', 'products.unique_id', 'products.name', 'products.image',
            'products.price', 'products.category_id',
            'categories.name as category_name', 'products.created_at'
        )
        .orderBy(sortColumn, order)
        .limit(limit)
        .offset(offset);

    res.json({ data, page, limit, total, totalPages: Math.ceil(total / limit) });
});

// GET /api/products/:id — single product with its category name (public)
productsRouter.get('/:id', async (req, res) => {
    const product = await db('products')
        .join('categories', 'products.category_id', 'categories.id')
        .select(
            'products.id', 'products.unique_id', 'products.name', 'products.image',
            'products.price', 'products.category_id',
            'categories.name as category_name', 'products.created_at'
        )
        .where('products.id', req.params.id)
        .first();
    if (!product) return res.status(404).json({ error: 'product not found' });
    res.json(product);
});

// POST /api/products (auth)
productsRouter.post('/', requireAuth, async (req, res) => {
    const err = validateProduct(req.body);
    if (err) return res.status(400).json({ error: err });
    const { name, image, price, category_id } = req.body;
    try {
        const [product] = await db('products')
            .insert({ name, image, price, category_id })
            .returning('*');
        res.status(201).json(product);
    } catch (e: any) {
        if (e.code === '23503') return res.status(400).json({ error: 'category_id does not exist' });
        throw e;
    }
});

// PUT /api/products/:id (auth)
productsRouter.put('/:id', requireAuth, async (req, res) => {
    const err = validateProduct(req.body);
    if (err) return res.status(400).json({ error: err });
    const { name, image, price, category_id } = req.body;
    try {
        const [product] = await db('products')
            .where({ id: req.params.id })
            .update({ name, image, price, category_id, updated_at: db.fn.now() })
            .returning('*');
        if (!product) return res.status(404).json({ error: 'product not found' });
        res.json(product);
    } catch (e: any) {
        if (e.code === '23503') return res.status(400).json({ error: 'category_id does not exist' });
        throw e;
    }
});

// DELETE /api/products/:id (auth)
productsRouter.delete('/:id', requireAuth, async (req, res) => {
    const count = await db('products').where({ id: req.params.id }).del();
    if (count === 0) return res.status(404).json({ error: 'product not found' });
    res.status(204).send();
});