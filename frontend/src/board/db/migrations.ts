import type { PGliteInterface } from '@electric-sql/pglite';

// Versioned schema for the board database.
//
// Append only: a released migration is never edited, because a snapshot on
// someone's disk has already run it. Each migration runs in its own
// transaction together with the schema_version bump, so a failure leaves the
// database at the previous version rather than half migrated.

export interface Migration {
  version: number;
  name: string;
  sql: string;
}


export const migrations: Migration[] = [
  {
    version: 1,
    name: 'boards',
    sql: `
      CREATE TABLE boards (
        id          text PRIMARY KEY,
        name        text NOT NULL,
        description text NOT NULL DEFAULT '',
        created_at  timestamptz NOT NULL DEFAULT now(),
        updated_at  timestamptz NOT NULL DEFAULT now()
      );

      -- (board_id, id) keys: element ids are only unique within a board,
      -- which is what lets an imported board keep its file's ids.
      CREATE TABLE elements (
        board_id    text NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        id          text NOT NULL,
        parent_id   text,
        level       text NOT NULL CHECK (level IN ('context','container','component','code')),
        catalog_id  text,
        name        text NOT NULL,
        description text,
        technology  text,
        props       jsonb,
        x real, y real, w real, h real,
        ord         integer NOT NULL,
        PRIMARY KEY (board_id, id),
        FOREIGN KEY (board_id, parent_id) REFERENCES elements(board_id, id) ON DELETE CASCADE
      );
      CREATE INDEX elements_parent ON elements(board_id, parent_id);

      CREATE TABLE relations (
        board_id  text NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        id        text NOT NULL,
        from_id   text NOT NULL,
        to_id     text NOT NULL,
        protocol  text,
        mode      text CHECK (mode IS NULL OR mode IN ('', 'async')),
        label     text,
        ord       integer NOT NULL,
        PRIMARY KEY (board_id, id),
        FOREIGN KEY (board_id, from_id) REFERENCES elements(board_id, id) ON DELETE CASCADE,
        FOREIGN KEY (board_id, to_id)   REFERENCES elements(board_id, id) ON DELETE CASCADE
      );

      CREATE TABLE workflows (
        board_id  text NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        id        text NOT NULL,
        name      text NOT NULL,
        entry_id  text NOT NULL,
        request   jsonb NOT NULL,
        seed      bigint,
        ord       integer NOT NULL,
        PRIMARY KEY (board_id, id),
        FOREIGN KEY (board_id, entry_id) REFERENCES elements(board_id, id) ON DELETE CASCADE
      );

      -- One column per scope rather than a polymorphic scope_id, so deleting
      -- an element, relation or workflow cascades to its transforms.
      CREATE TABLE transforms (
        board_id    text NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        id          text NOT NULL,
        scope_kind  text NOT NULL CHECK (scope_kind IN ('board','element','relation','workflow')),
        element_id  text,
        relation_id text,
        workflow_id text,
        position    integer NOT NULL,
        name        text,
        disabled    boolean NOT NULL DEFAULT false,
        when_expr   text,
        ops         jsonb,
        script      text,
        PRIMARY KEY (board_id, id),
        FOREIGN KEY (board_id, element_id)  REFERENCES elements(board_id, id)  ON DELETE CASCADE,
        FOREIGN KEY (board_id, relation_id) REFERENCES relations(board_id, id) ON DELETE CASCADE,
        FOREIGN KEY (board_id, workflow_id) REFERENCES workflows(board_id, id) ON DELETE CASCADE,
        CHECK (
          (scope_kind = 'board'    AND element_id IS NULL AND relation_id IS NULL AND workflow_id IS NULL) OR
          (scope_kind = 'element'  AND element_id IS NOT NULL AND relation_id IS NULL AND workflow_id IS NULL) OR
          (scope_kind = 'relation' AND relation_id IS NOT NULL AND element_id IS NULL AND workflow_id IS NULL) OR
          (scope_kind = 'workflow' AND workflow_id IS NOT NULL AND element_id IS NULL AND relation_id IS NULL)
        )
      );

      -- Past replays, so the time machine can reopen one exactly as it ran.
      CREATE TABLE runs (
        board_id    text NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        id          text NOT NULL,
        workflow_id text NOT NULL,
        created_at  timestamptz NOT NULL DEFAULT now(),
        seed        bigint,
        trace       jsonb NOT NULL,
        PRIMARY KEY (board_id, id),
        FOREIGN KEY (board_id, workflow_id) REFERENCES workflows(board_id, id) ON DELETE CASCADE
      );
    `,
  },
  {
    version: 2,
    name: 'board node style',
    sql: `
      ALTER TABLE boards ADD COLUMN node_style text NOT NULL DEFAULT 'card'
        CHECK (node_style IN ('card', 'icon'));
    `,
  },
  {
    version: 3,
    name: 'designs',
    sql: `
      -- Logos and icons the user drew, kept as strokes and text so they can be
      -- reopened. Not owned by a board: a component refers to one by id.
      CREATE TABLE designs (
        id         text PRIMARY KEY,
        name       text NOT NULL,
        doc        jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `,
  },
  {
    version: 4,
    name: 'relation consumer group',
    sql: `
      -- Subscribers of a fan-out sharing a group compete for each message.
      -- "group" is a reserved word, hence grp.
      ALTER TABLE relations ADD COLUMN grp text;
    `,
  },
  {
    version: 5,
    name: 'arrangement and arrows',
    sql: `
      ALTER TABLE boards ADD COLUMN layout text NOT NULL DEFAULT 'grid'
        CHECK (layout IN ('grid', 'layered-lr', 'layered-tb'));
      ALTER TABLE boards ADD COLUMN edge_style text NOT NULL DEFAULT 'straight'
        CHECK (edge_style IN ('straight', 'orthogonal', 'curved'));
      ALTER TABLE boards ADD COLUMN edge_colors text NOT NULL DEFAULT 'protocol'
        CHECK (edge_colors IN ('protocol', 'plain'));
      -- Where the user moved a box in the bird's-eye view, inside its parent.
      ALTER TABLE elements ADD COLUMN be_x real;
      ALTER TABLE elements ADD COLUMN be_y real;
      ALTER TABLE relations ADD COLUMN color text;
    `,
  },
  {
    version: 6,
    name: 'arrow bends',
    sql: `
      -- Where the user pulled the middle of an arrow, from the midpoint of its boxes.
      ALTER TABLE relations ADD COLUMN bend_x real;
      ALTER TABLE relations ADD COLUMN bend_y real;
    `,
  },
  {
    version: 7,
    name: 'hand-drawn arrows',
    sql: `
      -- A single bend became a whole route: sides for each end and a list of
      -- corners. A bend already drawn is kept as a route through that point.
      ALTER TABLE relations ADD COLUMN route jsonb;
      UPDATE relations SET route = jsonb_build_object('via', jsonb_build_array(jsonb_build_object('x', bend_x, 'y', bend_y)))
        WHERE bend_x IS NOT NULL AND bend_y IS NOT NULL;
      ALTER TABLE relations DROP COLUMN bend_x;
      ALTER TABLE relations DROP COLUMN bend_y;
    `,
  },
  {
    version: 8,
    name: 'box colours',
    sql: `
      -- A box's own fill and border, and the board's default per C4 level.
      ALTER TABLE elements ADD COLUMN fill text;
      ALTER TABLE elements ADD COLUMN stroke text;
      ALTER TABLE boards ADD COLUMN level_colors jsonb;
    `,
  },
  {
    version: 9,
    name: 'filled boxes',
    sql: `
      -- A box filled with its component's own colour. Per-level colours
      -- (version 8) were dropped before release.
      ALTER TABLE elements ADD COLUMN filled boolean NOT NULL DEFAULT false;
      ALTER TABLE boards DROP COLUMN level_colors;
    `,
  },
  {
    version: 10,
    name: 'fill components board-wide',
    sql: `
      -- Filling with the component's colour became one board-wide switch;
      -- the per-box flag (version 9) was dropped before release.
      ALTER TABLE boards ADD COLUMN fill_components boolean NOT NULL DEFAULT false;
      ALTER TABLE elements DROP COLUMN filled;
    `,
  },
  {
    version: 11,
    name: 'arrow look',
    sql: `
      -- How each arrow is drawn: width, dashes, its own shape and its heads.
      ALTER TABLE relations ADD COLUMN stroke_width text;
      ALTER TABLE relations ADD COLUMN stroke_style text;
      ALTER TABLE relations ADD COLUMN edge_style text;
      ALTER TABLE relations ADD COLUMN start_head text;
      ALTER TABLE relations ADD COLUMN end_head text;
    `,
  },
  {
    version: 12,
    name: 'bus arrows',
    sql: `
      -- A board may draw its arrows as buses. Postgres named the check v5
      -- added after its table and column.
      ALTER TABLE boards DROP CONSTRAINT boards_edge_style_check;
      ALTER TABLE boards ADD CONSTRAINT boards_edge_style_check
        CHECK (edge_style IN ('straight', 'orthogonal', 'curved', 'bus'));
    `,
  },
  {
    version: 13,
    name: 'projects and folders',
    sql: `
      -- A folder with no parent is a project. Deleting one takes everything
      -- inside it: folders, boards and, through them, their contents.
      CREATE TABLE folders (
        id         text PRIMARY KEY,
        parent_id  text REFERENCES folders(id) ON DELETE CASCADE,
        name       text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX folders_parent ON folders(parent_id);

      -- Nullable because saveBoard's upsert names no folder, and Postgres
      -- checks NOT NULL before it finds the row is there.
      ALTER TABLE boards ADD COLUMN folder_id text REFERENCES folders(id) ON DELETE CASCADE;
      CREATE INDEX boards_folder ON boards(folder_id);

      -- Boards from before folders move into one project.
      INSERT INTO folders (id, name) SELECT 'my-boards', 'My boards' WHERE EXISTS (SELECT 1 FROM boards);
      UPDATE boards SET folder_id = (SELECT id FROM folders WHERE id = 'my-boards');
    `,
  },
  {
    version: 14,
    name: 'component versions',
    sql: `
      -- The drawn version of a box is the rows themselves; the others are
      -- kept whole on it, so they go wherever it goes.
      ALTER TABLE elements ADD COLUMN version_name text;
      ALTER TABLE elements ADD COLUMN versions jsonb;

      -- A stored version's workflows have no row, and their runs must outlive
      -- a switch. saveBoard drops the runs of workflows that are gone.
      ALTER TABLE runs DROP CONSTRAINT runs_board_id_workflow_id_fkey;
    `,
  },
  {
    version: 15,
    name: 'box corners',
    sql: `
      -- A box's own corners, round or sharp; null is round.
      ALTER TABLE elements ADD COLUMN corners text;
    `,
  },
  {
    version: 16,
    name: 'fill follows the box style until chosen',
    sql: `
      -- Null is the box style's default: filled as icons, not as cards. A false
      -- from before was the column's default rather than a choice.
      ALTER TABLE boards ALTER COLUMN fill_components DROP NOT NULL;
      ALTER TABLE boards ALTER COLUMN fill_components DROP DEFAULT;
      UPDATE boards SET fill_components = NULL WHERE NOT fill_components;
    `,
  },
];

/** The version a fully migrated database reports. */
export const latestVersion = migrations[migrations.length - 1].version;

/**
 * Brings db up to latestVersion. Safe to call on every open: applied
 * migrations are skipped. A database newer than this build is refused rather
 * than written to — an older build touching a newer schema loses data.
 */
export async function migrate(db: PGliteInterface): Promise<number> {
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_version (version integer NOT NULL)`);
  const { rows } = await db.query<{ version: number }>(`SELECT max(version) AS version FROM schema_version`);
  const current = rows[0]?.version ?? 0;
  if (current > latestVersion) {
    throw new Error(`board database is schema v${current}; this build understands up to v${latestVersion}`);
  }
  for (const m of migrations) {
    if (m.version <= current) continue;
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      await tx.query(`INSERT INTO schema_version (version) VALUES ($1)`, [m.version]);
    });
  }
  return latestVersion;
}
