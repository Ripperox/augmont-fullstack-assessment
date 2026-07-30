
import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    // Needed for gen_random_uuid() below
    await knex.raw('CREATE EXTENSION IF NOT EXISTS pgcrypto');

    await knex.schema.createTable('users', (t) => {
        t.increments('id').primary();
        t.string('email').notNullable().unique();
        t.string('password_hash').notNullable();
        t.timestamps(true, true);
    });

    await knex.schema.createTable('categories', (t) => {
        t.increments('id').primary();
        t.uuid('unique_id').notNullable().unique().defaultTo(knex.raw('gen_random_uuid()'));
        t.string('name').notNullable();
        t.timestamps(true, true);
    });

    await knex.schema.createTable('products', (t) => {
        t.increments('id').primary();
        t.uuid('unique_id').notNullable().unique().defaultTo(knex.raw('gen_random_uuid()'));
        t.string('name').notNullable();
        t.string('image');
        t.decimal('price', 12, 2).notNullable().defaultTo(0);
        t.integer('category_id').notNullable()
            .references('id').inTable('categories').onDelete('CASCADE');
        t.timestamps(true, true);

        t.index('category_id');
        t.index('price');
        t.index('name');
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('products');
    await knex.schema.dropTableIfExists('categories');
    await knex.schema.dropTableIfExists('users');
}