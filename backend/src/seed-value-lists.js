const { randomUUID } = require('node:crypto');

async function insertAudit(connection, objectId, type) {
  await connection.execute(
    'INSERT INTO cassis_objects VALUES (?, ?, UTC_TIMESTAMP(3), ?, UTC_TIMESTAMP(3), ?)',
    [objectId, type, 'system', 'system'],
  );
}

async function seedValueLists(connection) {
  for (const name of ['classification', 'extraClass', 'recordType', 'documentType', 'fieldRole',
    'swedenRole', 'timeTableActivity', 'timeTableActivityType', 'externalCategory', 'processStep', 'subtype1', 'securityClass']) {
    const [existing] = await connection.execute('SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ?', [name]);
    let listId;
    if (existing.length) {
      listId = existing[0].objectId;
    } else {
      listId = randomUUID();
      await insertAudit(connection, listId, 'cassis_valuelist');
      await connection.execute('INSERT INTO cassis_valuelists (objectId, listName, listDescription) VALUES (?, ?, ?)',
        [listId, name, '']);
    }
  }
}

module.exports = { insertAudit, seedValueLists };
