// Makes the database a first visit to the web build starts from, so the browser
// restores it instead of running initdb. Made by the app's own code, so it has
// the same settings and migrations as any other. Run by `make web`.

// @ts-ignore: the frontend has no Node types; vite-node runs this on Node.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dumpBoardDb, openBoardDb } from '../src/board/db/client';

const db = await openBoardDb();
const snapshot = await dumpBoardDb(db);
await db.close();

const dir = new URL('../web/generated/', import.meta.url);
mkdirSync(dir, { recursive: true });
// Not named .gz: a server would then be tempted to unpack it on the way.
writeFileSync(new URL('empty-board.pgdata', dir), new Uint8Array(await snapshot.arrayBuffer()));
