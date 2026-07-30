import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db/knexfile';

export const authRouter = Router();

function signToken(userId: number): string {
    return jwt.sign({ userId }, process.env.JWT_SECRET as string, { expiresIn: '7d' });
}

authRouter.post('/register', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });

    const existing = await db('users').where({ email }).first();
    if (existing) return res.status(409).json({ error: 'email already registered' });

    const password_hash = await bcrypt.hash(password, 10);
    const [user] = await db('users').insert({ email, password_hash }).returning(['id', 'email']);

    res.status(201).json({ token: signToken(user.id), user });
});

authRouter.post('/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });

    const user = await db('users').where({ email }).first();
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: 'invalid credentials' });
    }

    res.json({ token: signToken(user.id), user: { id: user.id, email: user.email } });
});