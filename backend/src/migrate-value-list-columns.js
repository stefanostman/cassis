const references = [
  ['base_case', 'classification_ValueList', 'chk_case_classification_list', 'base_case', 'classification', 'classification'],
  ['base_case', 'extraclass_ValueList', 'chk_case_extraclass_list', 'base_case', 'extraclass', 'extraClass'],
  ['case_extraclass', 'value_ValueList', 'chk_extra_value_list', 'base_case', 'extraclass', 'extraClass'],
  ['base_record', 'recordType_ValueList', 'chk_record_type_list', 'base_record', 'recordType', 'recordType'],
  ['base_document', 'documentType_ValueList', 'chk_document_type_list', 'base_document', 'documentType', 'documentType'],
  ['cassis_field_templates', 'roleCode_ValueList', 'chk_field_template_role_list', 'cassis_field_templates', 'roleCode', 'fieldRole'],
  ['base_field', 'fieldRoleCode_ValueList', 'chk_base_field_role_list', 'base_field', 'fieldRoleCode', 'fieldRole'],
  ['cassis_timetableentry_templates', 'roleCode_ValueList', 'chk_timetable_template_role_list', 'cassis_timetableentry_templates', 'roleCode', 'swedenRole'],
  ['cassis_timetableentry_templates', 'externalCategory_ValueList', 'chk_timetable_template_external_category_list', 'cassis_timetableentry_templates', 'externalCategory', 'externalCategory'],
  ['cassis_timetableentry_templates', 'timeTableActivityKeyCode_ValueList', 'chk_timetable_template_activity_list', 'cassis_timetableentry_templates', 'timeTableActivityKeyCode', 'timeTableActivity'],
  ['cassis_timetableentry_templates', 'timetableActivityTypeCode_ValueList', 'chk_timetable_template_activity_type_list', 'cassis_timetableentry_templates', 'timetableActivityTypeCode', 'timeTableActivityType'],
  ['base_timetableentry', 'roleCode_ValueList', 'chk_timetable_entry_role_list', 'base_timetableentry', 'roleCode', 'swedenRole'],
  ['base_timetableentry', 'timeTableActivityKeyCode_ValueList', 'chk_timetable_entry_activity_list', 'base_timetableentry', 'timeTableActivityKeyCode', 'timeTableActivity'],
  ['base_timetableentry', 'timetableActivityTypeCode_ValueList', 'chk_timetable_entry_activity_type_list', 'base_timetableentry', 'timetableActivityTypeCode', 'timeTableActivityType'],
  ['cassis_caseprofile_templates', 'subtype1Code_ValueList', 'chk_caseprofile_template_subtype_list', 'cassis_caseprofile_templates', 'subtype1Code', 'subtype1'],
  ['cassis_caseprofile_templates', 'classCode_ValueList', 'chk_caseprofile_template_class_list', 'cassis_caseprofile_templates', 'classCode', 'classification'],
  ['cassis_caseprofile_templates', 'securityClassCode_ValueList', 'chk_caseprofile_template_security_list', 'cassis_caseprofile_templates', 'securityClassCode', 'securityClass'],
  ['base_caseprofile', 'subtype1Code_ValueList', 'chk_caseprofile_subtype_list', 'base_caseprofile', 'subtype1Code', 'subtype1'],
  ['base_caseprofile', 'classCode_ValueList', 'chk_caseprofile_class_list', 'base_caseprofile', 'classCode', 'classification'],
  ['base_caseprofile', 'securityClassCode_ValueList', 'chk_caseprofile_security_list', 'base_caseprofile', 'securityClassCode', 'securityClass'],
  ['base_activity', 'fieldRole_ValueList', 'chk_base_activity_field_role_list', 'base_activity', 'fieldRole', 'fieldRole'],
];

function normalizedCheck(clause) {
  return (clause || '').replace(/\\'/g, "'").replace(/`/g, '').replace(/\s+/g, '').toLowerCase();
}

async function migrateValueListColumns(connection) {
  const plan = [];
  for (const [table, column, constraint, objectType, attributeName, listName] of references) {
    const [columns] = await connection.execute(
      `SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE, COLLATION_NAME
       FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column],
    );
    if (!columns.length) continue;
    const definition = columns[0];
    if (definition.DATA_TYPE !== 'varchar' || definition.CHARACTER_MAXIMUM_LENGTH !== 100
      || definition.IS_NULLABLE !== 'NO' || definition.COLLATION_NAME !== 'utf8mb4_bin') {
      throw new Error(`Existing ${table}.${column} has an incompatible definition`);
    }

    const [metadata] = await connection.execute(
      `SELECT dataType, storageTable, storageColumn, valueListName FROM cassis_attribute_definitions
       WHERE objectType = ? AND attributeName = ?`, [objectType, attributeName],
    );
    if (metadata.length !== 1 || metadata[0].dataType !== 'valueList'
      || metadata[0].storageTable !== (table === 'base_case' && column === 'extraclass_ValueList' ? 'case_extraclass' : table === 'case_extraclass' ? 'case_extraclass' : table)
      || metadata[0].storageColumn !== (table === 'base_case' && column === 'extraclass_ValueList' ? 'value' : table === 'case_extraclass' ? 'value' : attributeName)
      || metadata[0].valueListName !== listName) {
      throw new Error(`No matching attribute metadata for ${table}.${column}; refusing to drop the column`);
    }

    const [invalidValues] = await connection.execute(
      `SELECT 1 FROM \`${table}\` WHERE \`${column}\` IS NULL OR BINARY \`${column}\` <> BINARY ? LIMIT 1`, [listName],
    );
    if (invalidValues.length) throw new Error(`${table}.${column} contains values that conflict with metadata list ${listName}`);

    const [constraints] = await connection.execute(
      `SELECT tc.CONSTRAINT_TYPE, tc.ENFORCED, cc.CHECK_CLAUSE FROM information_schema.TABLE_CONSTRAINTS tc
       LEFT JOIN information_schema.CHECK_CONSTRAINTS cc ON cc.CONSTRAINT_SCHEMA = tc.CONSTRAINT_SCHEMA
         AND cc.CONSTRAINT_NAME = tc.CONSTRAINT_NAME
       WHERE tc.CONSTRAINT_SCHEMA = DATABASE() AND tc.TABLE_NAME = ? AND tc.CONSTRAINT_NAME = ?`,
      [table, constraint],
    );
    if (constraints.length) {
      const check = normalizedCheck(constraints[0].CHECK_CLAUSE);
      const expectedChecks = [
        normalizedCheck(`BINARY ${column} = BINARY '${listName}'`),
        normalizedCheck(`(cast(\`${column}\` as char charset binary) = cast(_utf8mb4'${listName}' as char charset binary))`),
      ];
      if (constraints[0].CONSTRAINT_TYPE !== 'CHECK' || constraints[0].ENFORCED !== 'YES' || !expectedChecks.includes(check)) {
        throw new Error(`Existing constraint ${constraint} has an incompatible definition`);
      }
    }
    plan.push({ table, column, constraint, hasConstraint: constraints.length > 0 });
  }

  for (const { table, column, constraint, hasConstraint } of plan) {
    if (hasConstraint) await connection.query(`ALTER TABLE \`${table}\` DROP CHECK \`${constraint}\``);
    await connection.query(`ALTER TABLE \`${table}\` DROP COLUMN \`${column}\``);
  }
}

module.exports = { references, migrateValueListColumns };