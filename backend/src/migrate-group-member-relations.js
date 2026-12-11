const { randomUUID } = require('node:crypto');

async function migrateGroupMemberRelations(pool) {
  await pool.query(
    `DELETE r FROM cassis_relations r
     LEFT JOIN cassis_group_members gm
       ON gm.groupId = r.sourceId AND gm.userId = r.targetId
     LEFT JOIN cassis_groups g ON g.objectId = r.sourceId
     LEFT JOIN cassis_users u ON u.id = r.targetId
     WHERE r.relationType = 'hasMember'
       AND r.objectTypes = 'cassis_groups-cassis_users'
       AND (gm.groupId IS NULL OR g.objectId IS NULL OR u.id IS NULL)`,
  );

  const [members] = await pool.query('SELECT groupId, userId FROM cassis_group_members');
  for (const member of members) {
    await pool.execute(
      `INSERT IGNORE INTO cassis_relations (id, sourceId, targetId, objectTypes, relationType)
       VALUES (?, ?, ?, 'cassis_groups-cassis_users', 'hasMember')`,
      [randomUUID(), member.groupId, member.userId],
    );
  }
}

module.exports = { migrateGroupMemberRelations };
