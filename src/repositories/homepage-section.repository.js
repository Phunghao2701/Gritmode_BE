import pool from "../config/database.js";

const runner = (client) => client || pool;

const SECTION_FIELDS = `
  id,
  type,
  name,
  position,
  is_active,
  settings,
  content,
  created_at,
  updated_at
`;

export const homepageSectionRepository = {
  async list({ activeOnly = false } = {}, client) {
    const { rows } = await runner(client).query(
      `SELECT ${SECTION_FIELDS}
       FROM homepage_sections
       ${activeOnly ? "WHERE is_active = TRUE" : ""}
       ORDER BY position ASC, created_at ASC`,
    );
    return rows;
  },

  async replaceAll(sections = [], client) {
    const db = runner(client);
    // Serialize whole-layout saves so two concurrent admin saves cannot
    // interleave their delete/insert batches.
    await db.query("SELECT pg_advisory_xact_lock(18430201)");
    const currentRows = await this.list({}, client);
    const createdAtById = new Map(currentRows.map((section) => [String(section.id).toLowerCase(), section.created_at]));
    await db.query("DELETE FROM homepage_sections");

    for (const section of sections) {
      const values = [
        section.id || null,
        section.type,
        section.name,
        section.position,
        section.is_active,
        JSON.stringify(section.settings),
        JSON.stringify(section.content),
        section.id ? createdAtById.get(String(section.id).toLowerCase()) || null : null,
      ];
      await db.query(
        `INSERT INTO homepage_sections (id, type, name, position, is_active, settings, content, created_at, updated_at)
         VALUES (
           COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6::jsonb, $7::jsonb,
           COALESCE($8::timestamptz, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP
         )`,
        values,
      );
    }

    return this.list({}, client);
  },
};
