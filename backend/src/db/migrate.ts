import db from './knexfile';

async function main() {
    const [batch, log] = await db.migrate.latest();
    if (log.length === 0) {
        console.log('Already up to date.');
    } else {
        console.log(`Batch ${batch} ran ${log.length} migration(s):`);
        log.forEach((name: string) => console.log('  -', name));
    }
    await db.destroy();
}

main().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
});