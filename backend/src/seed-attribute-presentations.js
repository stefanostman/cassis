const timetableActivityView = 'timetableActivities';

const attributePresentations = [
  ['objectName', 1, true],
  ['description', 2, true],
  ['owner', 3, false],
  ['fromDate', 4, false],
  ['toDate', 5, false],
  ['externalId', 6, true],
  ['sortOrder', 7, false],
  ['isExternallyControlled', 8, true],
  ['direction', 9, false],
  ['numberOfDays', 10, true],
  ['level', 11, true],
  ['roleCode', 12, true],
  ['externalCategory', 13, true],
  ['subtemplateAnchor', 14, true],
  ['timeTableActivityKeyCode', 15, true],
  ['timetableActivityTypeCode', 16, true],
  ['timetableId', 17, true],
  ['timeTableName', 18, true],
].map(([attributeName, displayOrder, isVisible]) => ({
  objectType: 'cassis_timetableentry_templates',
  attributeName,
  viewKey: timetableActivityView,
  displayOrder,
  isVisible,
}));

const tabularViewColumns = [
  ['cassis_timetables', 'timetables', ['object_name', 'description', 'owner', 'fromDate', 'toDate', 'isSubtemplate', 'dataSteward', 'dataResponsible']],
  ['cassis_relations', 'relations', ['sourceId', 'targetId', 'objectTypes', 'relationType']],
  ['cassis_field_templates', 'fieldTemplates', ['object_name', 'description', 'processStep', 'isBlockingDistribution', 'roleCode', 'distributionGroupName']],
  ['cassis_groups', 'groups', ['name', 'administratorFullName', 'description']],
  ['cassis_group_members', 'groupMembers', ['fullName', 'username']],
  ['cassis_users', 'users', ['username', 'fullName', 'roles']],
  ['cassis_roles', 'roles', ['object_name', 'description', 'administratorFullName']],
  ['cassis_valuelists', 'valueLists', ['listName', 'listDescription']],
  ['cassis_valuelistelements', 'valueListValues', ['code', 'value']],
  ['cassis_search_results', 'searchResults', ['objectType', 'created', 'createdBy', 'diaryNumber', 'caseSentence', 'name', 'recordType', 'documentType', 'filetype', 'filesize', 'filename', 'originalFilename']],
  ['base_record', 'records', ['name', 'recordType', 'caseId']],
  ['base_document', 'documents', ['name', 'documentType', 'filetype', 'filesize']],
  ['case_extraclass', 'extraClass', ['value']],
];

for (const [objectType, viewKey, attributeNames] of tabularViewColumns) {
  attributeNames.forEach((attributeName, index) => {
    attributePresentations.push({ objectType, attributeName, viewKey, displayOrder: index + 1, isVisible: true });
  });
}

async function seedAttributePresentations(connection) {
  const [existing] = await connection.execute(
    'SELECT objectType, attributeName, viewKey FROM cassis_attribute_presentations',
  );
  const existingKeys = new Set(existing.map((item) => `${item.objectType}\u0000${item.attributeName}\u0000${item.viewKey}`));
  for (const presentation of attributePresentations) {
    const key = `${presentation.objectType}\u0000${presentation.attributeName}\u0000${presentation.viewKey}`;
    if (existingKeys.has(key)) continue;
    await connection.execute(
      `INSERT INTO cassis_attribute_presentations
       (objectType, attributeName, viewKey, displayOrder, isVisible, sectionKey, sectionLabel, labelOverride)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL)`,
      [presentation.objectType, presentation.attributeName, presentation.viewKey,
        presentation.displayOrder, presentation.isVisible ? 1 : 0],
    );
    existingKeys.add(key);
  }
}

async function listAttributePresentations(connection, objectType, viewKey) {
  const [rows] = await connection.execute(
    `SELECT p.objectType, p.attributeName, p.viewKey, p.displayOrder, p.isVisible,
       p.sectionKey, p.sectionLabel, p.labelOverride, d.label
     FROM cassis_attribute_presentations p
     JOIN cassis_attribute_definitions d ON d.objectType = p.objectType AND d.attributeName = p.attributeName
     WHERE p.objectType = ? AND p.viewKey = ? ORDER BY p.displayOrder, p.attributeName`,
    [objectType, viewKey],
  );
  return rows.map((row) => ({ ...row, isVisible: Boolean(row.isVisible) }));
}

module.exports = {
  timetableActivityView, attributePresentations, seedAttributePresentations, listAttributePresentations,
};