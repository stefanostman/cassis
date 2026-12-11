require('dotenv').config({ quiet: true });

const pool = require('./db');

async function migrateCaseProfileSecurityList(connection) {
  const [columns] = await connection.execute(
    `SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLUMN_DEFAULT, COLLATION_NAME
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'cassis_caseprofile_templates' AND COLUMN_NAME = 'securityClassCode_ValueList'`,
  );
  if (!columns.length) return;
  const column = columns[0];
  if (column.DATA_TYPE !== 'varchar' || column.CHARACTER_MAXIMUM_LENGTH !== 100
      || column.IS_NULLABLE !== 'NO' || column.COLLATION_NAME !== 'utf8mb4_bin'
      || !['securityClassCode', 'securityClass'].includes(column.COLUMN_DEFAULT)) {
    throw new Error('cassis_caseprofile_templates.securityClassCode_ValueList has an incompatible definition');
  }

  const [oldLists] = await connection.execute(
    'SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ? FOR UPDATE', ['securityClassCode'],
  );
  let targetListId;
  if (oldLists.length) {
    const [targetLists] = await connection.execute(
      'SELECT objectId FROM cassis_valuelists WHERE BINARY listName = BINARY ? FOR UPDATE', ['securityClass'],
    );
    if (!targetLists.length) throw new Error('The securityClass value list is missing');
    targetListId = targetLists[0].objectId;
    const [conflicts] = await connection.execute(
      `SELECT oldElement.objectId, oldElement.value FROM cassis_valuelistelements oldElement
       JOIN cassis_valuelistelements targetElement ON targetElement.listId = ?
         AND BINARY targetElement.value = BINARY oldElement.value
       WHERE oldElement.listId = ? LIMIT 1`,
      [targetListId, oldLists[0].objectId],
    );
    if (conflicts.length) {
      throw new Error(`Cannot remove securityClassCode: value '${conflicts[0].value}' already exists in securityClass`);
    }
  }

  const [constraints] = await connection.execute(
    `SELECT tc.CONSTRAINT_TYPE, cc.CHECK_CLAUSE FROM information_schema.TABLE_CONSTRAINTS tc
     LEFT JOIN information_schema.CHECK_CONSTRAINTS cc ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
       AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
     WHERE tc.CONSTRAINT_SCHEMA = DATABASE() AND tc.TABLE_NAME = 'cassis_caseprofile_templates'
       AND tc.CONSTRAINT_NAME = 'chk_caseprofile_template_security_list'`,
  );
  if (constraints.length && constraints[0].CONSTRAINT_TYPE !== 'CHECK') {
    throw new Error('Constraint chk_caseprofile_template_security_list has an incompatible type');
  }
  const checkClause = constraints[0]?.CHECK_CLAUSE || '';
  const hasExpectedCheck = checkClause.includes("'securityClass'") && !checkClause.includes("'securityClassCode'");

  if (column.COLUMN_DEFAULT !== 'securityClass' || !hasExpectedCheck) {
    if (constraints.length) {
      await connection.query('ALTER TABLE cassis_caseprofile_templates DROP CHECK chk_caseprofile_template_security_list');
    }
    await connection.execute(
      `UPDATE cassis_caseprofile_templates SET securityClassCode_ValueList = 'securityClass'
       WHERE BINARY securityClassCode_ValueList = BINARY 'securityClassCode'`,
    );
    await connection.query(
      `ALTER TABLE cassis_caseprofile_templates MODIFY COLUMN securityClassCode_ValueList
       VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL DEFAULT 'securityClass'`,
    );
    await connection.query(
      `ALTER TABLE cassis_caseprofile_templates ADD CONSTRAINT chk_caseprofile_template_security_list
       CHECK (BINARY securityClassCode_ValueList = BINARY 'securityClass')`,
    );
  }

  if (oldLists.length) {
    const transactionConnection = typeof connection.getConnection === 'function'
      ? await connection.getConnection()
      : connection;
    try {
      await transactionConnection.beginTransaction();
      await transactionConnection.execute(
        'UPDATE cassis_valuelistelements SET listId = ? WHERE listId = ?',
        [targetListId, oldLists[0].objectId],
      );
      await transactionConnection.execute(
        'DELETE FROM cassis_objects WHERE objectId = ? AND objectType = ?',
        [oldLists[0].objectId, 'cassis_valuelist'],
      );
      await transactionConnection.commit();
    } catch (error) {
      await transactionConnection.rollback();
      throw error;
    } finally {
      if (transactionConnection !== connection) transactionConnection.release();
    }
  }
}

if (require.main === module) {
  migrateCaseProfileSecurityList(pool).catch((error) => {
    console.error('Case-profile security-list migration failed:', error.message);
    process.exitCode = 1;
  }).finally(() => pool.end());
}

module.exports = { migrateCaseProfileSecurityList };