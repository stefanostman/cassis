const attributeDefinitions = [
  { objectType: 'base_case', attributeName: 'classification', label: 'Klassificering', dataType: 'valueList', storageTable: 'base_case', storageColumn: 'classification', valueListName: 'classification', isRequired: true, minLength: 1, maxLength: 8 },
  { objectType: 'base_case', attributeName: 'extraclass', label: 'Extraklass', dataType: 'valueList', storageTable: 'case_extraclass', storageColumn: 'value', valueListName: 'extraClass', isMultiValue: true, maxLength: 50 },
  { objectType: 'base_record', attributeName: 'recordType', label: 'Handlingstyp', dataType: 'valueList', storageTable: 'base_record', storageColumn: 'recordType', valueListName: 'recordType', isRequired: true, minLength: 1, maxLength: 100 },
  { objectType: 'base_document', attributeName: 'documentType', label: 'Dokumenttyp', dataType: 'valueList', storageTable: 'base_document', storageColumn: 'documentType', valueListName: 'documentType', isRequired: true, minLength: 1, maxLength: 100 },
  { objectType: 'cassis_field_templates', attributeName: 'processStep', label: 'Processteg', dataType: 'valueList', storageTable: 'cassis_field_templates', storageColumn: 'processStep', valueListName: 'processStep', isRequired: true, minLength: 1, maxLength: 64 },
  { objectType: 'cassis_field_templates', attributeName: 'roleCode', label: 'Områdesroll', dataType: 'valueList', storageTable: 'cassis_field_templates', storageColumn: 'roleCode', valueListName: 'fieldRole', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_field', attributeName: 'fieldRoleCode', label: 'Fältroll', dataType: 'valueList', storageTable: 'base_field', storageColumn: 'fieldRoleCode', valueListName: 'fieldRole', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'roleCode', label: 'Roll', dataType: 'valueList', storageTable: 'cassis_timetableentry_templates', storageColumn: 'roleCode', valueListName: 'swedenRole', maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'externalCategory', label: 'Extern kategori', dataType: 'valueList', storageTable: 'cassis_timetableentry_templates', storageColumn: 'externalCategory', valueListName: 'externalCategory', maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'timeTableActivityKeyCode', label: 'Aktivitet', dataType: 'valueList', storageTable: 'cassis_timetableentry_templates', storageColumn: 'timeTableActivityKeyCode', valueListName: 'timeTableActivity', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'timetableActivityTypeCode', label: 'Aktivitetstyp', dataType: 'valueList', storageTable: 'cassis_timetableentry_templates', storageColumn: 'timetableActivityTypeCode', valueListName: 'timeTableActivityType', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'objectName', label: 'Namn', dataType: 'string', storageTable: 'cassis_timetableentry_templates', storageColumn: 'objectName', isRequired: true, minLength: 1, maxLength: 256 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'description', label: 'Beskrivning', dataType: 'string', storageTable: 'cassis_timetableentry_templates', storageColumn: 'description', isRequired: true, maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'owner', label: 'Ägare', dataType: 'string', storageTable: 'cassis_timetableentry_templates', storageColumn: 'owner', isRequired: true, maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'fromDate', label: 'Från datum', dataType: 'date', storageTable: 'cassis_timetableentry_templates', storageColumn: 'fromDate', isRequired: true },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'toDate', label: 'Till datum', dataType: 'date', storageTable: 'cassis_timetableentry_templates', storageColumn: 'toDate' },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'externalId', label: 'Externt ID', dataType: 'string', storageTable: 'cassis_timetableentry_templates', storageColumn: 'externalId', isRequired: true, maxLength: 36 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'sortOrder', label: 'Sorteringsordning', dataType: 'integer', storageTable: 'cassis_timetableentry_templates', storageColumn: 'sortOrder', isRequired: true },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'isExternallyControlled', label: 'Externt styrd', dataType: 'boolean', storageTable: 'cassis_timetableentry_templates', storageColumn: 'isExternallyControlled', isRequired: true },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'direction', label: 'Riktning', dataType: 'string', storageTable: 'cassis_timetableentry_templates', storageColumn: 'direction', maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'numberOfDays', label: 'Antal dagar', dataType: 'integer', storageTable: 'cassis_timetableentry_templates', storageColumn: 'numberOfDays', isRequired: true },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'level', label: 'Nivå', dataType: 'integer', storageTable: 'cassis_timetableentry_templates', storageColumn: 'level' },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'subtemplateAnchor', label: 'Delmall', dataType: 'objectReference', storageTable: 'cassis_timetableentry_templates', storageColumn: 'subtemplateAnchor', maxLength: 128 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'timetableId', label: 'Tidtabells-ID', dataType: 'objectReference', storageTable: 'cassis_timetableentry_templates', storageColumn: 'timetableId', isRequired: true, maxLength: 36 },
  { objectType: 'cassis_timetableentry_templates', attributeName: 'timeTableName', label: 'Tidtabellsnamn', dataType: 'string', storageTable: 'cassis_timetableentry_templates', storageColumn: 'timeTableName', isRequired: true, maxLength: 128 },
  { objectType: 'base_timetableentry', attributeName: 'roleCode', label: 'Roll', dataType: 'valueList', storageTable: 'base_timetableentry', storageColumn: 'roleCode', valueListName: 'swedenRole', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_timetableentry', attributeName: 'timeTableActivityKeyCode', label: 'Aktivitet', dataType: 'valueList', storageTable: 'base_timetableentry', storageColumn: 'timeTableActivityKeyCode', valueListName: 'timeTableActivity', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_timetableentry', attributeName: 'timetableActivityTypeCode', label: 'Aktivitetstyp', dataType: 'valueList', storageTable: 'base_timetableentry', storageColumn: 'timetableActivityTypeCode', valueListName: 'timeTableActivityType', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'cassis_caseprofile_templates', attributeName: 'subtype1Code', label: 'Undertyp 1', dataType: 'valueList', storageTable: 'cassis_caseprofile_templates', storageColumn: 'subtype1Code', valueListName: 'subtype1', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'cassis_caseprofile_templates', attributeName: 'classCode', label: 'Klassificering', dataType: 'valueList', storageTable: 'cassis_caseprofile_templates', storageColumn: 'classCode', valueListName: 'classification', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'cassis_caseprofile_templates', attributeName: 'securityClassCode', label: 'Säkerhetsklass', dataType: 'valueList', storageTable: 'cassis_caseprofile_templates', storageColumn: 'securityClassCode', valueListName: 'securityClass', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_caseprofile', attributeName: 'subtype1Code', label: 'Undertyp 1', dataType: 'valueList', storageTable: 'base_caseprofile', storageColumn: 'subtype1Code', valueListName: 'subtype1', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_caseprofile', attributeName: 'classCode', label: 'Klassificering', dataType: 'valueList', storageTable: 'base_caseprofile', storageColumn: 'classCode', valueListName: 'classification', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_caseprofile', attributeName: 'securityClassCode', label: 'Säkerhetsklass', dataType: 'valueList', storageTable: 'base_caseprofile', storageColumn: 'securityClassCode', valueListName: 'securityClass', isRequired: true, minLength: 1, maxLength: 128 },
  { objectType: 'base_activity', attributeName: 'fieldRole', label: 'Fältroll', dataType: 'valueList', storageTable: 'base_activity', storageColumn: 'fieldRole', valueListName: 'fieldRole', isRequired: true, minLength: 1, maxLength: 128 },
];

attributeDefinitions.push(
  { objectType: 'cassis_timetables', attributeName: 'object_name', label: 'Namn', dataType: 'string', storageTable: 'cassis_timetables', storageColumn: 'object_name', isRequired: true, maxLength: 128 },
  { objectType: 'cassis_timetables', attributeName: 'description', label: 'Beskrivning', dataType: 'string', storageTable: 'cassis_timetables', storageColumn: 'description', isRequired: true, maxLength: 256 },
  { objectType: 'cassis_timetables', attributeName: 'owner', label: 'Ägare', dataType: 'string', storageTable: 'cassis_timetables', storageColumn: 'owner', isRequired: true, maxLength: 128 },
  { objectType: 'cassis_timetables', attributeName: 'fromDate', label: 'Från datum', dataType: 'date', storageTable: 'cassis_timetables', storageColumn: 'fromDate', isRequired: true },
  { objectType: 'cassis_timetables', attributeName: 'toDate', label: 'Till datum', dataType: 'date', storageTable: 'cassis_timetables', storageColumn: 'toDate' },
  { objectType: 'cassis_timetables', attributeName: 'isSubtemplate', label: 'Delmall', dataType: 'boolean', storageTable: 'cassis_timetables', storageColumn: 'isSubtemplate', isRequired: true },
  { objectType: 'cassis_timetables', attributeName: 'dataSteward', label: 'Data Steward', dataType: 'string', storageTable: 'cassis_timetables', storageColumn: 'dataSteward', isRequired: true, maxLength: 45 },
  { objectType: 'cassis_timetables', attributeName: 'dataResponsible', label: 'Dataansvarig', dataType: 'string', storageTable: 'cassis_timetables', storageColumn: 'dataResponsible', isRequired: true, maxLength: 45 },
  { objectType: 'cassis_relations', attributeName: 'sourceId', label: 'Från', dataType: 'objectReference', storageTable: 'cassis_relations', storageColumn: 'sourceId', isRequired: true, maxLength: 36 },
  { objectType: 'cassis_relations', attributeName: 'targetId', label: 'Till', dataType: 'objectReference', storageTable: 'cassis_relations', storageColumn: 'targetId', isRequired: true, maxLength: 36 },
  { objectType: 'cassis_relations', attributeName: 'objectTypes', label: 'Objekttyper', dataType: 'string', storageTable: 'cassis_relations', storageColumn: 'objectTypes', isRequired: true, maxLength: 101 },
  { objectType: 'cassis_relations', attributeName: 'relationType', label: 'Relationstyp', dataType: 'string', storageTable: 'cassis_relations', storageColumn: 'relationType', isRequired: true, maxLength: 100 },
  { objectType: 'cassis_field_templates', attributeName: 'object_name', label: 'Namn', dataType: 'string', storageTable: 'cassis_field_templates', storageColumn: 'object_name', isRequired: true, maxLength: 256 },
  { objectType: 'cassis_field_templates', attributeName: 'description', label: 'Beskrivning', dataType: 'string', storageTable: 'cassis_field_templates', storageColumn: 'description', isRequired: true, maxLength: 256 },
  { objectType: 'cassis_field_templates', attributeName: 'isBlockingDistribution', label: 'Fördelas senare', dataType: 'boolean', storageTable: 'cassis_field_templates', storageColumn: 'isBlockingDistribution', isRequired: true },
  { objectType: 'cassis_field_templates', attributeName: 'distributionGroupName', label: 'Distributionsgrupp', dataType: 'string' },
  { objectType: 'cassis_groups', attributeName: 'name', label: 'Namn', dataType: 'string', storageTable: 'cassis_groups', storageColumn: 'name', isRequired: true, maxLength: 100 },
  { objectType: 'cassis_groups', attributeName: 'administratorFullName', label: 'Administratör', dataType: 'string' },
  { objectType: 'cassis_groups', attributeName: 'description', label: 'Beskrivning', dataType: 'text', storageTable: 'cassis_groups', storageColumn: 'description' },
  { objectType: 'cassis_group_members', attributeName: 'fullName', label: 'Namn', dataType: 'string' },
  { objectType: 'cassis_group_members', attributeName: 'username', label: 'Användarnamn', dataType: 'string' },
  { objectType: 'cassis_users', attributeName: 'username', label: 'Användarnamn', dataType: 'string', storageTable: 'cassis_users', storageColumn: 'username', isRequired: true, maxLength: 50 },
  { objectType: 'cassis_users', attributeName: 'fullName', label: 'Fullständigt namn', dataType: 'string', storageTable: 'cassis_users', storageColumn: 'fullName', isRequired: true, maxLength: 45 },
  { objectType: 'cassis_users', attributeName: 'roles', label: 'Roller', dataType: 'string' },
  { objectType: 'cassis_roles', attributeName: 'object_name', label: 'Rollnamn', dataType: 'string', storageTable: 'cassis_roles', storageColumn: 'object_name', isRequired: true, maxLength: 128 },
  { objectType: 'cassis_roles', attributeName: 'description', label: 'Beskrivning', dataType: 'text', storageTable: 'cassis_roles', storageColumn: 'description', maxLength: 512 },
  { objectType: 'cassis_roles', attributeName: 'administratorId', label: 'Administratör', dataType: 'objectReference', storageTable: 'cassis_roles', storageColumn: 'administratorId', isRequired: false, maxLength: 36 },
  { objectType: 'cassis_roles', attributeName: 'administratorFullName', label: 'Administratörsnamn', dataType: 'string' },
  { objectType: 'cassis_valuelists', attributeName: 'listName', label: 'Värdelista', dataType: 'string', storageTable: 'cassis_valuelists', storageColumn: 'listName', isRequired: true, maxLength: 100 },
  { objectType: 'cassis_valuelists', attributeName: 'listDescription', label: 'Beskrivning', dataType: 'string', storageTable: 'cassis_valuelists', storageColumn: 'listDescription', maxLength: 255 },
  { objectType: 'cassis_valuelistelements', attributeName: 'code', label: 'Nyckel', dataType: 'string', storageTable: 'cassis_valuelistelements', storageColumn: 'code', maxLength: 128 },
  { objectType: 'cassis_valuelistelements', attributeName: 'value', label: 'Kort text', dataType: 'string', storageTable: 'cassis_valuelistelements', storageColumn: 'value', isRequired: true, maxLength: 255 },
  { objectType: 'cassis_search_results', attributeName: 'objectType', label: 'object_typ', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'created', label: 'created', dataType: 'datetime' },
  { objectType: 'cassis_search_results', attributeName: 'createdBy', label: 'createdBy', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'diaryNumber', label: 'diary_number', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'caseSentence', label: 'CaseSentence', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'name', label: 'name', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'recordType', label: 'recordType', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'documentType', label: 'documentType', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'filetype', label: 'filetype', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'filesize', label: 'filesize', dataType: 'integer' },
  { objectType: 'cassis_search_results', attributeName: 'filename', label: 'filename', dataType: 'string' },
  { objectType: 'cassis_search_results', attributeName: 'originalFilename', label: 'originalFilename', dataType: 'string' },
  { objectType: 'base_record', attributeName: 'caseId', label: 'Ärende', dataType: 'objectReference' },
  { objectType: 'base_record', attributeName: 'name', label: 'Handling', dataType: 'string', storageTable: 'base_record', storageColumn: 'name', isRequired: true, maxLength: 50 },
  { objectType: 'base_document', attributeName: 'name', label: 'Namn', dataType: 'string', storageTable: 'base_document', storageColumn: 'name', isRequired: true, maxLength: 100 },
  { objectType: 'base_document', attributeName: 'filetype', label: 'Filtyp', dataType: 'string', storageTable: 'base_document', storageColumn: 'filetype', isRequired: true, maxLength: 4 },
  { objectType: 'base_document', attributeName: 'filesize', label: 'Storlek (byte)', dataType: 'integer', storageTable: 'base_document', storageColumn: 'filesize', isRequired: true },
  { objectType: 'case_extraclass', attributeName: 'value', label: 'Värde', dataType: 'string', storageTable: 'case_extraclass', storageColumn: 'value', isRequired: true, maxLength: 50 },
);

async function seedAttributeDefinitions(connection) {
  const [existing] = await connection.execute(
    'SELECT objectType, attributeName FROM cassis_attribute_definitions',
  );
  const existingKeys = new Set(existing.map((item) => `${item.objectType}\u0000${item.attributeName}`));
  for (const definition of attributeDefinitions) {
    const key = `${definition.objectType}\u0000${definition.attributeName}`;
    if (existingKeys.has(key)) continue;
    await connection.execute(
      `INSERT INTO cassis_attribute_definitions
       (objectType, attributeName, label, dataType, storageTable, storageColumn, valueListName,
        isMultiValue, isRequired, minLength, maxLength)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [definition.objectType, definition.attributeName, definition.label, definition.dataType,
        definition.storageTable ?? null, definition.storageColumn ?? null, definition.valueListName ?? null,
        definition.isMultiValue ? 1 : 0, definition.isRequired ? 1 : 0,
        definition.minLength ?? null, definition.maxLength ?? null],
    );
    existingKeys.add(key);
  }
}

module.exports = { attributeDefinitions, seedAttributeDefinitions };