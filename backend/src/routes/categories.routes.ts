import { Router } from 'express';
import db from '../db/knexfile';
import { requireAuth } from '../middleware/auth';

export const categoriesRouter = Router();

// GET /api/categories — list (public)
categoriesRouter.get('/', async (_req, res) => {
    const categories = await db('categories').select('*').orderBy('name');
    res.json(categories);
});

// POST /api/categories — create (auth)
categoriesRouter.post('/', requireAuth, async (req, res) => {
    const { name } = req.body ?? {};
    if (!name) return res.status(400).json({ error: 'name is required' });
    const [category] = await db('categories').insert({ name }).returning('*');
    res.status(201).json(category);
});

// PUT /api/categories/:id — update (auth)
categoriesRouter.put('/:id', requireAuth, async (req, res) => {
    const { name } = req.body ?? {};
    if (!name) return res.status(400).json({ error: 'name is required' });
    const [category] = await db('categories')
        .where({ id: req.params.id })
        .update({ name, updated_at: db.fn.now() })
        .returning('*');
    if (!category) return res.status(404).json({ error: 'category not found' });
    res.json(category);
});

// DELETE /api/categories/:id — delete (auth)
categoriesRouter.delete('/:id', requireAuth, async (req, res) => {
    const count = await db('categories').where({ id: req.params.id }).del();
    if (count === 0) return res.status(404).json({ error: 'category not found' });
    res.status(204).send();
});