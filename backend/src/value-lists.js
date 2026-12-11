const { rolePermissions } = require('./roles');

async function getAttributeDefinitions(connection) {
  const [rows] = await connection.execute(
    `SELECT objectType, attributeName, label, dataType, storageTable, storageColumn, valueListName,
       isMultiValue, isRequired, minLength, maxLength, minimumValue, maximumValue,
       validationPattern, validationMessage, helpText
     FROM cassis_attribute_definitions ORDER BY objectType, attributeName`,
  );
  return rows.map((row) => ({ ...row, isMultiValue: Boolean(row.isMultiValue), isRequired: Boolean(row.isRequired) }));
}

function valueListBindings(attributeDefinitions) {
  const bindings = {};
  for (const definition of attributeDefinitions) {
    if (definition.dataType !== 'valueList' || !definition.valueListName) continue;
    (bindings[definition.objectType] ||= {})[definition.attributeName] = definition.valueListName;
  }
  return bindings;
}

async function getValueListBindings(connection) {
  return valueListBindings(await getAttributeDefinitions(connection));
}

async function validateValueLists(connection, data, bindings) {
  const entries = Object.entries(bindings);
  const listNames = entries.map(([, listName]) => listName);
  const placeholders = listNames.map(() => '?').join(', ');
  const [rows] = await connection.execute(
    `SELECT l.listName, e.value FROM cassis_valuelists l
     JOIN cassis_valuelistelements e ON e.listId = l.objectId WHERE l.listName IN (${placeholders})`,
    listNames,
  );
  const lists = new Map();
  for (const { listName, value } of rows) {
    if (!lists.has(listName)) lists.set(listName, new Set());
    lists.get(listName).add(value);
  }
  for (const [field, listName] of entries) {
    const input = data[field];
    const allowed = lists.get(listName);
    if (allowed && (Array.isArray(input) ? input : [input]).some((value) => !allowed.has(value))) {
      const error = new Error(`${field} must contain only values from ${listName}`);
      error.status = 400;
      throw error;
    }
  }
}

function valueListConstraints(listName, attributeDefinitions) {
  const fields = attributeDefinitions.filter((definition) => definition.dataType === 'valueList'
    && definition.valueListName === listName);
  return {
    boundFields: fields.map((definition) => `${definition.objectType}.${definition.attributeName}`),
    maxValueLength: Math.min(255, ...fields.map((definition) => definition.maxLength ?? 255)),
  };
}

function valueListElement(objectId, code, value, listName) {
  return {
    objectId,
    code,
    value,
    supported: listName !== 'userRole' || Object.hasOwn(rolePermissions, value),
  };
}

async function listValueListDefinitions(connection) {
  const definitions = await getAttributeDefinitions(connection);
  const [rows] = await connection.execute(
    `SELECT l.objectId, l.listName, l.listDescription, e.objectId AS elementId, e.code, e.value
     FROM cassis_valuelists l LEFT JOIN cassis_valuelistelements e ON e.listId = l.objectId`,
  );
  const lists = new Map();
  for (const row of rows) {
    if (!lists.has(row.objectId)) {
      lists.set(row.objectId, {
        objectId: row.objectId, listName: row.listName, listDescription: row.listDescription,
        ...valueListConstraints(row.listName, definitions), values: [],
      });
    }
    if (row.elementId !== null) lists.get(row.objectId).values.push(valueListElement(row.elementId, row.code, row.value, row.listName));
  }
  const result = [...lists.values()];
  for (const list of result) list.values.sort((a, b) => a.value.localeCompare(b.value, 'sv'));
  return result.sort((a, b) => a.listName.localeCompare(b.listName, 'sv'));
}

module.exports = { getAttributeDefinitions, getValueListBindings, validateValueLists, valueListConstraints, valueListElement, listValueListDefinitions };

