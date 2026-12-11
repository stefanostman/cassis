import { afterNextRender, Component, computed, effect, HostListener, signal, untracked } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface BaseObject {
  objectId: string;
  objectType: 'base_case' | 'base_record';
  created: string;
  createdBy: string;
  lastUpdated: string;
  lastUpdatedBy: string;
}

interface Case extends BaseObject {
  diaryNumber: string;
  classification: string;
  extraclass: string[];
  caseSentence: string;
}

interface RecordItem extends BaseObject {
  caseId: string;
  name: string;
  description: string;
  recordType: string;
}

interface DocumentItem {
  objectId: string;
  recordId: string;
  name: string;
  documentType: string;
  filetype: string;
  filesize: number;
  filename: string;
  originalFilename: string | null;
}

interface Relation {
  id: string;
  sourceId: string;
  targetId: string;
  objectTypes: string;
  relationType: string;
  automatic: boolean;
}

interface SearchResult {
  objectId: string;
  objectType: 'base_case' | 'base_record' | 'base_document';
  created: string;
  createdBy: string;
  diaryNumber: string | null;
  caseSentence: string | null;
  name: string | null;
  recordType: string | null;
  recordId: string | null;
  documentType: string | null;
  filetype: string | null;
  filesize: number | null;
  filename: string | null;
  originalFilename: string | null;
}

interface ConversationPost {
  id: string;
  caseId: string;
  authorName: string;
  body: string;
  created: string;
  updated: string;
  isOwn: boolean;
}

interface ConversationDraft {
  composing: boolean;
  newText: string;
  editingId: string;
  editingText: string;
}

interface LoginResponse {
  token: string;
  username: string;
  mustChangePassword: boolean;
}

interface ValueListEntry {
  listName: string;
  code: string;
  value: string;
}

interface AttributeDefinition {
  objectType: string;
  attributeName: string;
  label: string;
  dataType: string;
  storageTable: string | null;
  storageColumn: string | null;
  valueListName: string | null;
  isMultiValue: boolean;
  isRequired: boolean;
  minLength: number | null;
  maxLength: number | null;
  minimumValue: string | null;
  maximumValue: string | null;
  validationPattern: string | null;
  validationMessage: string | null;
  helpText: string | null;
}

interface ValueListBindings {
  base_case: { classification: string; extraclass: string };
  base_record: { recordType: string };
  base_document: { documentType: string };
  cassis_timetableentry_templates: { roleCode: string; externalCategory: string; timeTableActivityKeyCode: string; timetableActivityTypeCode: string };
}

interface CurrentUser {
  username: string;
  mustChangePassword: boolean;
  roles: string[];
  permissions: string[];
  webPermissions?: string[];
  supportedUserRoles: string[];
}

interface ValueListElement {
  objectId: string;
  code: string;
  value: string;
  supported: boolean;
}

interface ValueListDefinition {
  objectId: string;
  listName: string;
  listDescription: string;
  boundFields: string[];
  maxValueLength: number;
  values: ValueListElement[];
}

interface RoleObject {
  objectId: string;
  objectName: string;
  description: string;
  administratorId: string | null;
  administratorUsername: string;
  administratorFullName: string;
  supported: boolean;
}

interface ManagedUser {
  id: string;
  username: string;
  fullName: string;
  roles: string[];
  mustChangePassword: boolean;
}

interface Timetable {
  objectId: string;
  object_name: string;
  description: string;
  owner: string;
  fromDate: string;
  toDate: string | null;
  isSubtemplate: boolean | null;
  dataSteward: string | null;
  dataResponsible: string | null;
}

interface TimetableActivity {
  objectId: string;
  objectName: string;
  description: string;
  owner: string;
  fromDate: string;
  toDate: string | null;
  externalId: string;
  sortOrder: number;
  isExternallyControlled: boolean;
  direction: string | null;
  numberOfDays: number;
  level: number | null;
  roleCode: string;
  externalCategory: string;
  subtemplateAnchor: string;
  timeTableActivityKeyCode: string;
  timetableActivityTypeCode: string;
  timetableId: string;
  timeTableName: string;
}

interface AttributePresentation {
  objectType: string;
  attributeName: string;
  viewKey: string;
  displayOrder: number;
  isVisible: boolean;
  label: string;
  labelOverride: string | null;
}

type AdminPresentationView = 'timetables' | 'relations' | 'fieldTemplates' | 'groups' | 'groupMembers' | 'roles' | 'roleMembers' | 'users' | 'valueLists' | 'valueListValues' | 'searchResults' | 'records' | 'documents' | 'extraClass';

interface AdminTableColumn {
  key: string;
  label: string;
}

interface CassisGroup {
  objectId: string;
  name: string;
  administratorId: string;
  administratorUsername: string;
  administratorFullName: string;
  description: string;
}

interface GroupUser {
  id: string;
  username: string;
  fullName: string;
}

interface FieldTemplate {
  objectId: string;
  object_name: string;
  description: string;
  processStep: string;
  isBlockingDistribution: boolean;
  roleCode: string;
  distributionGroup: string;
  distributionGroupName: string | null;
}

interface TableSort {
  key: string;
  direction: 'asc' | 'desc';
}

type FormMode = 'view' | 'create' | 'edit';
type Menu = 'search' | 'create' | 'admin';
type AdminPanel = 'users' | 'roles' | 'relations' | 'valueLists' | 'timetables' | 'groups' | 'fieldTemplates' | null;
type ValueListTab = 'values' | 'description';
type ValueListSortKey = 'code' | 'value';

@Component({
  imports: [DatePipe, FormsModule, NgTemplateOutlet],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  protected readonly username = signal('');
  protected readonly mustChangePassword = signal(false);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly cases = signal<Case[]>([]);
  protected readonly records = signal<RecordItem[]>([]);
  protected readonly documents = signal<DocumentItem[]>([]);
  protected readonly relations = signal<Relation[]>([]);
  protected readonly relationRoles = signal<RoleObject[]>([]);
  protected readonly relationUsers = signal<GroupUser[]>([]);
  protected readonly valueLists = signal<Record<string, string[]>>({});
  protected readonly attributeDefinitions = signal<AttributeDefinition[]>([]);
  protected readonly tablePresentations = signal<Record<string, AttributePresentation[]>>({});
  protected readonly permissions = signal<string[]>([]);
  protected readonly userMessage = signal('');
  protected readonly relationMessage = signal('');
  protected readonly users = signal<ManagedUser[]>([]);
  protected readonly usersLoaded = signal(false);
  protected readonly listDefinitions = signal<ValueListDefinition[]>([]);
  protected readonly listDefinitionsLoaded = signal(false);
  protected readonly valueListMessage = signal('');
  protected readonly timetables = signal<Timetable[]>([]);
  protected readonly timetablesLoaded = signal(false);
  protected readonly timetableMessage = signal('');
  protected readonly timetableStewards = signal<string[]>([]);
  protected readonly timetableActivities = signal<TimetableActivity[]>([]);
  protected readonly timetableActivityValues = signal<Record<string, ValueListEntry[]>>({});
  protected readonly roles = signal<RoleObject[]>([]);
  protected readonly rolesLoaded = signal(false);
  protected readonly roleUsers = signal<GroupUser[]>([]);
  protected readonly roleMembers = signal<GroupUser[]>([]);
  protected readonly rolesMessage = signal('');
  protected readonly groups = signal<CassisGroup[]>([]);
  protected readonly groupUsers = signal<GroupUser[]>([]);
  protected readonly groupMembers = signal<GroupUser[]>([]);
  protected readonly groupsLoaded = signal(false);
  protected readonly groupMessage = signal('');
  protected readonly fieldTemplates = signal<FieldTemplate[]>([]);
  protected readonly fieldTemplatesLoaded = signal(false);
  protected readonly fieldTemplateRoleValues = signal<string[]>([]);
  protected readonly fieldTemplateProcessStepValues = signal<string[]>([]);
  protected readonly fieldTemplateMessage = signal('');
  protected readonly results = signal<SearchResult[]>([]);
  protected readonly searched = signal(false);
  protected readonly searchVisible = signal(true);
  protected readonly selectedCaseId = signal('');
  protected readonly conversationPosts = signal<ConversationPost[]>([]);
  protected readonly conversationVisible = signal(false);
  protected readonly conversationLoading = signal(false);
  protected readonly conversationLoaded = signal(false);
  protected readonly conversationSaving = signal(false);
  protected readonly conversationError = signal('');
  protected readonly openRecordIds = signal<Set<string>>(new Set());
  protected readonly selectedCase = computed(() => this.cases().find((item) => item.objectId === this.selectedCaseId()));
  private readonly conversationCaseId = computed(() => this.selectedCase()?.objectId ?? '');
  protected readonly conversationForCaseId = signal('');
  protected readonly caseRecords = computed(() => {
    const caseId = this.selectedCaseId();
    if (!caseId) return [];
    const relatedIds = new Set(this.relations()
      .filter((relation) => !relation.automatic && relation.sourceId === caseId)
      .map((relation) => relation.targetId));
    return this.records()
      .filter((item) => item.caseId === caseId || relatedIds.has(item.objectId))
      .sort((a, b) => a.created.localeCompare(b.created));
  });
  protected loginUsername = '';
  protected password = '';
  protected searchQuery = '';
  protected caseMode: FormMode = 'view';
  protected recordMode: FormMode = 'view';
  protected editingRecordId = '';
  protected caseForm = this.emptyCase();
  protected caseExtraValues: string[] = [];
  protected recordForm = this.emptyRecord();
  protected documentRecordId = '';
  protected documentName = '';
  protected documentType = '';
  protected documentFile: File | null = null;
  protected documentFileError = '';
  protected documentDragging = false;
  protected documentMenu: { item: DocumentItem; x: number; y: number } | null = null;
  protected editingDocument: DocumentItem | null = null;
  protected editingDocumentName = '';
  protected relationForm = { sourceId: '', targetId: '', relationType: '' };
  protected selectedRelation: Relation | null = null;
  protected newUsername = '';
  protected newFullName = '';
  protected newPassword = '';
  protected newUserMustChangePassword = false;
  protected changePassword = '';
  protected changePasswordConfirm = '';
  protected bulkDefaultPassword = '';
  protected bulkUsersText = '';
  protected userSearch = '';
  protected selectedUser: ManagedUser | null = null;
  protected timetableForm = { object_name: '', description: '', owner: '', fromDate: '', toDate: '', isSubtemplate: false, dataSteward: '', dataResponsible: '' };
  protected selectedTimetable: Timetable | null = null;
  protected timetableEditForm = { object_name: '', description: '', owner: '', fromDate: '', toDate: '', isSubtemplate: false, dataSteward: '', dataResponsible: '' };
  protected activityForm = this.emptyTimetableActivity();
  protected timetableActivityEditorOpen = false;
  protected timetableActivitySearch = '';
  protected selectedRole: RoleObject | null = null;
  protected roleTab: 'properties' | 'members' = 'properties';
  protected roleForm = { objectName: '', administratorId: '', description: '' };
  protected roleEditForm = { administratorId: '', description: '' };
  protected roleMemberToAdd = '';
  protected selectedGroup: CassisGroup | null = null;
  protected groupTab: 'properties' | 'members' = 'properties';
  protected groupForm = { name: '', administratorId: '', description: '' };
  protected groupEditForm = { administratorId: '', description: '' };
  protected groupMemberToAdd = '';
  protected adminListSearch = { timetables: '', relations: '', fieldTemplates: '', groups: '', roles: '', valueLists: '' };
  private readonly adminTableDefaults: Record<AdminPresentationView, AdminTableColumn[]> = {
    timetables: [
      { key: 'object_name', label: 'Namn' }, { key: 'description', label: 'Beskrivning' },
      { key: 'owner', label: 'Ägare' }, { key: 'fromDate', label: 'Från datum' },
      { key: 'toDate', label: 'Till datum' }, { key: 'isSubtemplate', label: 'Delmall' },
      { key: 'dataSteward', label: 'Data Steward' }, { key: 'dataResponsible', label: 'Dataansvarig' },
    ],
    relations: [
      { key: 'sourceId', label: 'Från' }, { key: 'targetId', label: 'Till' },
      { key: 'objectTypes', label: 'Objekttyper' }, { key: 'relationType', label: 'Relationstyp' },
    ],
    fieldTemplates: [
      { key: 'object_name', label: 'Namn' }, { key: 'description', label: 'Beskrivning' },
      { key: 'processStep', label: 'Processteg' }, { key: 'isBlockingDistribution', label: 'Fördelas senare' },
      { key: 'roleCode', label: 'Områdesroll' }, { key: 'distributionGroupName', label: 'Distributionsgrupp' },
    ],
    groups: [
      { key: 'name', label: 'Namn' }, { key: 'administratorFullName', label: 'Administratör' },
      { key: 'description', label: 'Beskrivning' },
    ],
    groupMembers: [{ key: 'fullName', label: 'Namn' }, { key: 'username', label: 'Användarnamn' }],
    roles: [{ key: 'objectName', label: 'Namn' }, { key: 'administratorFullName', label: 'Administratör' }, { key: 'description', label: 'Beskrivning' }],
    roleMembers: [{ key: 'fullName', label: 'Namn' }, { key: 'username', label: 'Användarnamn' }],
    users: [
      { key: 'username', label: 'Användarnamn' }, { key: 'fullName', label: 'Fullständigt namn' },
    ],
    valueLists: [{ key: 'listName', label: 'Värdelista' }, { key: 'listDescription', label: 'Beskrivning' }],
    valueListValues: [{ key: 'code', label: 'Nyckel' }, { key: 'value', label: 'Kort text' }],
    searchResults: [
      { key: 'objectType', label: 'object_typ' }, { key: 'created', label: 'created' },
      { key: 'createdBy', label: 'createdBy' }, { key: 'diaryNumber', label: 'diary_number' },
      { key: 'caseSentence', label: 'CaseSentence' }, { key: 'name', label: 'name' },
      { key: 'recordType', label: 'recordType' }, { key: 'documentType', label: 'documentType' },
      { key: 'filetype', label: 'filetype' }, { key: 'filesize', label: 'filesize' },
      { key: 'filename', label: 'filename' }, { key: 'originalFilename', label: 'originalFilename' },
    ],
    records: [{ key: 'name', label: 'Handling' }, { key: 'recordType', label: 'Typ' }, { key: 'caseId', label: 'Ärende' }],
    documents: [
      { key: 'name', label: 'Namn' }, { key: 'documentType', label: 'Dokumenttyp' },
      { key: 'filetype', label: 'Filtyp' }, { key: 'filesize', label: 'Storlek (byte)' },
    ],
    extraClass: [{ key: 'value', label: 'Värde' }],
  };

  private async loadAdminPresentations(viewKey: AdminPresentationView, objectType: string): Promise<AttributePresentation[]> {
    const presentations = await this.request<AttributePresentation[]>(
      `/attribute-presentations?objectType=${encodeURIComponent(objectType)}&viewKey=${encodeURIComponent(viewKey)}`,
    );
    this.tablePresentations.update((current) => ({ ...current, [viewKey]: presentations }));
    return presentations;
  }

  protected adminColumnsFor(viewKey: AdminPresentationView): AdminTableColumn[] {
    return this.columnsFromPresentations(this.tablePresentations()[viewKey] ?? [], this.adminTableDefaults[viewKey]);
  }

  private columnsFromPresentations<T extends string>(
    presentations: readonly AttributePresentation[],
    fallback: readonly { key: T; label: string }[],
  ): { key: T; label: string }[] {
    const byAttribute = new Map(presentations.map((presentation) => [presentation.attributeName, presentation]));
    return fallback.flatMap((column, fallbackIndex) => {
      const presentation = byAttribute.get(column.key);
      if (presentation && !presentation.isVisible) return [];
      return [{
        ...column,
        label: presentation?.labelOverride?.trim() || presentation?.label || column.label,
        displayOrder: presentation?.displayOrder ?? fallbackIndex + 1,
        fallbackIndex,
      }];
    }).sort((left, right) => left.displayOrder - right.displayOrder || left.fallbackIndex - right.fallbackIndex)
      .map(({ key, label }) => ({ key, label }));
  }

  protected adminCellText(viewKey: AdminPresentationView, item: unknown, key: string): string {
    const row = item as Record<string, unknown>;
    const value = row[key];
    if (viewKey === 'relations' && (key === 'sourceId' || key === 'targetId')) return this.objectLabel(String(value ?? ''));
    if (viewKey === 'relations' && key === 'relationType') {
      return `${value || '—'}${row['automatic'] ? ' (automatisk)' : ''}`;
    }
    if (viewKey === 'groups' && key === 'administratorFullName') return String(value || row['administratorUsername'] || '—');
    if (viewKey === 'groupMembers' && key === 'fullName') return String(value || '—');
    if (viewKey === 'users' && key === 'roles') return Array.isArray(value) ? value.join(', ') || 'Ingen roll' : 'Ingen roll';
    if (viewKey === 'timetables' && key === 'isSubtemplate') return value === null ? '—' : '';
    if (viewKey === 'fieldTemplates' && key === 'isBlockingDistribution') return '';
    if (viewKey === 'searchResults' && key === 'diaryNumber') {
      return row['objectType'] === 'base_case' ? String(value || '(utan diarienummer)') : '—';
    }
    if (viewKey === 'searchResults' && key === 'name') {
      return row['objectType'] === 'base_record' || row['objectType'] === 'base_document'
        ? String(value || '(utan namn)') : '—';
    }
    if (viewKey === 'records' && key === 'caseId') return value !== this.selectedCaseId() ? 'Kopplad' : 'Aktuellt ärende';
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  protected adminCellShowsCheck(viewKey: AdminPresentationView, item: unknown, key: string): boolean {
    const row = item as Record<string, unknown>;
    return (viewKey === 'timetables' && key === 'isSubtemplate' && row[key] === true)
      || (viewKey === 'fieldTemplates' && key === 'isBlockingDistribution' && row[key] === true);
  }
  protected selectedFieldTemplate: FieldTemplate | null = null;
  protected fieldTemplateForm = this.emptyFieldTemplateForm();
  protected selectedTimetableActivity: TimetableActivity | null = null;
  private readonly activityColumnLabels: Partial<Record<keyof TimetableActivity, string>> = {
    objectName: 'Namn', description: 'Beskrivning', owner: 'Ägare', fromDate: 'Från datum', toDate: 'Till datum',
    externalId: 'Externt ID', sortOrder: 'Sorteringsordning', isExternallyControlled: 'Externt styrd',
    direction: 'Riktning', numberOfDays: 'Antal dagar', level: 'Nivå', roleCode: 'Roll',
    externalCategory: 'Extern kategori', subtemplateAnchor: 'Delmall', timeTableActivityKeyCode: 'Aktivitet',
    timetableActivityTypeCode: 'Aktivitetstyp', timetableId: 'Tidtabells-ID', timeTableName: 'Tidtabellsnamn',
  };
  private readonly defaultActivityColumns: { key: keyof TimetableActivity; label: string }[] = [
    { key: 'objectName', label: 'Namn' }, { key: 'description', label: 'Beskrivning' },
    { key: 'externalId', label: 'Externt ID' }, { key: 'isExternallyControlled', label: 'Externt styrd' },
    { key: 'numberOfDays', label: 'Antal dagar' },
    { key: 'level', label: 'Nivå' }, { key: 'roleCode', label: 'Roll' },
    { key: 'externalCategory', label: 'Extern kategori' }, { key: 'subtemplateAnchor', label: 'Delmall' },
    { key: 'timeTableActivityKeyCode', label: 'Aktivitet' }, { key: 'timetableActivityTypeCode', label: 'Aktivitetstyp' },
    { key: 'timetableId', label: 'Tidtabells-ID' }, { key: 'timeTableName', label: 'Tidtabellsnamn' },
  ];
  protected activityColumns = [...this.defaultActivityColumns];
  protected selectedValueList: ValueListDefinition | null = null;
  protected listName = '';
  protected listDescription = '';
  protected listCode = '';
  protected listValue = '';
  protected valueListTab: ValueListTab = 'values';
  protected valueListSearchDraft = '';
  protected valueListSearch = '';
  protected valueListSortKey: ValueListSortKey = 'value';
  protected valueListSortDirection: 'asc' | 'desc' = 'asc';
  protected tableSorts: Record<string, TableSort> = Object.create(null);
  protected openMenu: Menu | null = null;
  protected adminPanel: AdminPanel = null;
  private lastSearchQuery = '';
  private token = '';
  private conversationRequest = 0;
  private readonly conversationDrafts = new Map<string, ConversationDraft>();

  constructor() {
    effect((onCleanup) => {
      const caseId = this.conversationCaseId();
      const username = this.username();
      untracked(() => {
        this.conversationRequest++;
        this.conversationForCaseId.set(caseId);
        this.conversationPosts.set([]);
        this.conversationError.set('');
        this.conversationLoading.set(false);
        this.conversationLoaded.set(false);
        if (!caseId || !username) return;
        void this.loadConversation(caseId);
        const timer = setInterval(() => {
          if (!this.conversationSaving()) void this.loadConversation(caseId);
        }, 10000);
        onCleanup(() => clearInterval(timer));
      });
    });
    afterNextRender(() => {
      this.token = sessionStorage.getItem('cassisToken') || '';
      this.username.set(sessionStorage.getItem('cassisUsername') || '');
      if (this.token && this.username()) void this.run(async () => {
        await this.refresh();
        this.restoreConversationTab();
      });
    });
  }

  protected get editing(): boolean {
    return this.caseDraftChanged || this.recordMode !== 'view' || Boolean(this.documentRecordId || this.editingDocument);
  }

  private get caseDraftChanged(): boolean {
    if (this.caseMode === 'view') return false;
    if (this.caseMode === 'create') {
      return Boolean(this.caseForm.diaryNumber || this.caseForm.classification || this.caseForm.caseSentence
        || this.caseForm.extraclass || this.caseExtraValues.length);
    }
    const original = this.selectedCase();
    if (!original) return true;
    const extraValues = this.isMultiValueAttribute('base_case', 'extraclass') && this.valueLists()['extraclass']
      ? this.caseExtraValues
      : this.caseForm.extraclass.split('\n').map((value) => value.trim()).filter(Boolean);
    return this.caseForm.diaryNumber !== original.diaryNumber
      || this.caseForm.classification !== original.classification
      || this.caseForm.caseSentence !== original.caseSentence
      || this.caseForm.extraclass !== original.extraclass.join('\n')
      || extraValues.length !== original.extraclass.length
      || extraValues.some((value, index) => value !== original.extraclass[index]);
  }

  private confirmDiscardCaseDraft(): boolean {
    if (!this.caseDraftChanged) return true;
    if (!confirm('Kasta osparade ändringar i ärendet?')) return false;
    this.cancelCase();
    return true;
  }

  protected toggleMenu(menu: Menu): void {
    this.openMenu = this.openMenu === menu ? null : menu;
  }

  @HostListener('document:click')
  protected closeMenu(): void {
    this.openMenu = null;
    this.documentMenu = null;
  }

  @HostListener('document:keydown.escape')
  protected closeDocumentMenu(): void {
    this.documentMenu = null;
  }

  protected menuFocusOut(event: FocusEvent): void {
    if (!(event.currentTarget instanceof HTMLElement) ||
        !(event.relatedTarget instanceof Node) ||
        !event.currentTarget.contains(event.relatedTarget)) {
      this.closeMenu();
    }
  }

  protected menuEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !this.openMenu) return;
    event.preventDefault();
    const menu = (event.target as HTMLElement).closest('details');
    this.closeMenu();
    menu?.querySelector('summary')?.focus();
  }

  protected showSearch(input: HTMLInputElement): void {
    if (!this.confirmDiscardCaseDraft()) return;
    if (this.caseMode !== 'view') this.cancelCase();
    this.adminPanel = null;
    this.conversationVisible.set(false);
    this.searchVisible.set(true);
    this.closeMenu();
    setTimeout(() => input.focus());
  }

  protected showAdmin(panel: Exclude<AdminPanel, null>): void {
    if (!this.confirmDiscardCaseDraft()) return;
    if (this.caseMode === 'create') this.cancelCase();
    this.searchVisible.set(false);
    this.conversationVisible.set(false);
    if (panel === 'users' && this.adminPanel !== 'users') {
      void this.run(async () => Promise.all([
        this.loadUsers(), this.loadAdminPresentations('users', 'cassis_users'),
      ]).then(() => undefined));
    }
    if (panel === 'relations' && this.adminPanel !== 'relations') {
      void this.run(async () => {
        const [relations, roles, users, groups] = await Promise.all([
          this.request<Relation[]>('/relations'),
          this.request<RoleObject[]>('/roles'),
          this.request<GroupUser[]>('/roles/users'),
          this.request<CassisGroup[]>('/groups'),
          this.loadAdminPresentations('relations', 'cassis_relations'),
        ]);
        this.relationRoles.set(roles);
        this.relationUsers.set(users);
        this.groups.set(groups);
        this.setRelations(relations);
      });
    }
    if (panel === 'valueLists' && this.adminPanel !== 'valueLists') {
      void this.run(async () => Promise.all([
        this.loadValueListDefinitions(),
        this.loadAdminPresentations('valueLists', 'cassis_valuelists'),
        this.loadAdminPresentations('valueListValues', 'cassis_valuelistelements'),
      ]).then(() => undefined));
    }
    if (panel === 'timetables' && this.adminPanel !== 'timetables') {
      void this.run(async () => {
        const [timetables, stewards] = await Promise.all([
          this.request<Timetable[]>('/timetables'), this.request<string[]>('/timetable-stewards'),
          this.loadAdminPresentations('timetables', 'cassis_timetables'),
        ]);
        this.timetables.set(timetables);
        this.timetableStewards.set(stewards);
        this.timetablesLoaded.set(true);
      });
    }
    if (panel === 'roles' && this.adminPanel !== 'roles') {
      void this.run(async () => {
        const [roles, users] = await Promise.all([
          this.request<RoleObject[]>('/roles'), this.request<GroupUser[]>('/roles/users'),
          this.loadAdminPresentations('roles', 'cassis_roles'),
          this.loadAdminPresentations('roleMembers', 'cassis_roles'),
        ]);
        this.roles.set(roles);
        this.roleUsers.set(users);
        this.rolesLoaded.set(true);
      });
    }
    if (panel === 'groups' && this.adminPanel !== 'groups') {
      void this.run(async () => {
        const [groups, users] = await Promise.all([
          this.request<CassisGroup[]>('/groups'), this.request<GroupUser[]>('/groups/users'),
          this.loadAdminPresentations('groups', 'cassis_groups'),
          this.loadAdminPresentations('groupMembers', 'cassis_group_members'),
        ]);
        this.groups.set(groups);
        this.groupUsers.set(users);
        this.groupsLoaded.set(true);
      });
    }
    if (panel === 'fieldTemplates' && this.adminPanel !== 'fieldTemplates') {
      void this.run(async () => {
        const [templates, groups, values] = await Promise.all([
          this.request<FieldTemplate[]>('/field-templates'), this.request<CassisGroup[]>('/groups'),
          this.request<ValueListEntry[]>('/value-lists'),
          this.loadAdminPresentations('fieldTemplates', 'cassis_field_templates'),
        ]);
        const roleDefinition = this.attributeDefinitions().find((definition) => definition.objectType === 'cassis_field_templates'
          && definition.attributeName === 'roleCode' && definition.dataType === 'valueList' && definition.valueListName);
        const processStepDefinition = this.attributeDefinitions().find((definition) => definition.objectType === 'cassis_field_templates'
          && definition.attributeName === 'processStep' && definition.dataType === 'valueList' && definition.valueListName);
        if (!roleDefinition?.valueListName || !processStepDefinition?.valueListName) {
          throw new Error('Värdelistornas kopplingar saknas i attributmetadata för områdesmallar.');
        }
        this.fieldTemplates.set(templates);
        this.groups.set(groups);
        this.groupsLoaded.set(true);
        this.fieldTemplatesLoaded.set(true);
        this.fieldTemplateRoleValues.set(values.filter((item) => item.listName === roleDefinition.valueListName)
          .map((item) => item.value).sort((a, b) => a.localeCompare(b, 'sv')));
        this.fieldTemplateProcessStepValues.set(values.filter((item) => item.listName === processStepDefinition.valueListName)
          .map((item) => item.value).sort((a, b) => a.localeCompare(b, 'sv')));
      });
    }
    this.adminPanel = panel;
    this.closeMenu();
  }

  protected openConversationTab(): void {
    const url = new URL(window.location.href);
    url.searchParams.set('conversation', '1');
    const caseId = this.selectedCaseId();
    if (caseId) url.searchParams.set('caseId', caseId);
    else url.searchParams.delete('caseId');
    window.open(url.toString(), '_blank');
  }

  private restoreConversationTab(): void {
    const params = new URLSearchParams(window.location.search);
    if (params.get('conversation') !== '1') return;
    const caseId = params.get('caseId');
    const selectedCase = this.cases().find((item) => item.objectId === caseId);
    if (selectedCase) this.selectCase(selectedCase);
    document.title = selectedCase ? `Konversation ${selectedCase.diaryNumber || '(utan diarienummer)'}` : 'Konversation';
    this.adminPanel = null;
    this.searchVisible.set(false);
    this.conversationVisible.set(true);
  }

  protected createCaseFromMenu(heading: HTMLElement): void {
    if (!this.can('case:create') || this.busy()) return;
    if (this.editing) {
      if (!confirm('Avbryt pågående redigering och skapa ett nytt ärende?')) {
        this.closeMenu();
        return;
      }
      this.cancelCase();
      this.cancelRecord();
      this.cancelDocument();
      this.cancelDocumentEdit();
    }
    this.adminPanel = null;
    this.searchVisible.set(false);
    this.conversationVisible.set(false);
    this.closeMenu();
    this.newCase();
    heading.focus();
  }

  private emptyCase() {
    return { diaryNumber: '', classification: '', extraclass: '', caseSentence: '' };
  }

  private emptyRecord() {
    return { caseId: '', name: '', description: '', recordType: '' };
  }

  private emptyTimetableActivity() {
    return { objectName: '', description: '', owner: '', fromDate: '', toDate: '', externalId: '',
      sortOrder: 0, isExternallyControlled: false, direction: '', numberOfDays: 0, level: null as number | null,
      roleCode: '', externalCategory: '', subtemplateAnchor: '', timeTableActivityKeyCode: '', timetableActivityTypeCode: '' };
  }

  private timetableActivityForm(activity: TimetableActivity | null = null) {
    if (!activity) return this.emptyTimetableActivity();
    return {
      objectName: activity.objectName, description: activity.description, owner: activity.owner,
      fromDate: activity.fromDate, toDate: activity.toDate || '', externalId: activity.externalId,
      sortOrder: activity.sortOrder, isExternallyControlled: activity.isExternallyControlled,
      direction: activity.direction || '', numberOfDays: activity.numberOfDays, level: activity.level,
      roleCode: activity.roleCode, externalCategory: activity.externalCategory,
      subtemplateAnchor: activity.subtemplateAnchor, timeTableActivityKeyCode: activity.timeTableActivityKeyCode,
      timetableActivityTypeCode: activity.timetableActivityTypeCode,
    };
  }

  private async request<T>(path: string, method = 'GET', body?: object): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const formData = body instanceof FormData;
    if (body && !formData) headers['Content-Type'] = 'application/json';
    const response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body ? formData ? body : JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
      if (response.status === 401 && path !== '/auth/login') this.clearSession();
      const payload: { error?: string } = await response.json();
      throw new Error(payload.error || `HTTP ${response.status}`);
    }
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  }

  protected async run(action: () => Promise<void>): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      console.error('Request failed:', error);
      this.error.set(error instanceof Error ? error.message : 'Ett oväntat fel inträffade.');
    } finally {
      this.busy.set(false);
    }
  }

  protected async login(): Promise<void> {
    await this.run(async () => {
      const result = await this.request<LoginResponse>('/auth/login', 'POST', {
        username: this.loginUsername,
        password: this.password,
      });
      this.password = '';
      this.token = result.token;
      this.mustChangePassword.set(Boolean(result.mustChangePassword));
      this.username.set(result.username);
      sessionStorage.setItem('cassisToken', this.token);
      sessionStorage.setItem('cassisUsername', result.username);
      if (!this.mustChangePassword()) await this.refresh();
    });
  }

  protected async logout(): Promise<void> {
    if ((this.editing || this.userDraftChanged || this.relationDraftChanged || this.valueListDraftChanged
      || Object.values(this.timetableForm).some(Boolean) || this.timetableDetailDraftChanged
      || this.groupDraftChanged
      || this.fieldTemplateDraftChanged
      || [...this.conversationDrafts.values()].some((draft) => draft.newText.trim() || draft.editingId))
      && !confirm('Logga ut och kasta osparade ändringar?')) return;
    await this.run(async () => {
      await this.request<void>('/auth/logout', 'POST');
      this.clearSession();
    });
  }

  private clearSession(): void {
    this.token = '';
    this.mustChangePassword.set(false);
    this.username.set('');
    sessionStorage.removeItem('cassisToken');
    sessionStorage.removeItem('cassisUsername');
    this.cases.set([]);
    this.records.set([]);
    this.documents.set([]);
    this.relations.set([]);
    this.valueLists.set({});
    this.attributeDefinitions.set([]);
    this.permissions.set([]);
    this.userMessage.set('');
    this.relationMessage.set('');
    this.users.set([]);
    this.usersLoaded.set(false);
    this.listDefinitions.set([]);
    this.listDefinitionsLoaded.set(false);
    this.valueListMessage.set('');
    this.timetables.set([]);
    this.timetablesLoaded.set(false);
    this.timetableMessage.set('');
    this.timetableStewards.set([]);
    this.timetableActivities.set([]);
    this.timetableActivityValues.set({});
    this.groups.set([]);
    this.groupUsers.set([]);
    this.groupMembers.set([]);
    this.groupsLoaded.set(false);
    this.groupMessage.set('');
    this.selectedGroup = null;
    this.groupForm = this.emptyGroupForm();
    this.groupEditForm = { administratorId: '', description: '' };
    this.groupMemberToAdd = '';
    this.fieldTemplates.set([]);
    this.fieldTemplatesLoaded.set(false);
    this.fieldTemplateRoleValues.set([]);
    this.fieldTemplateProcessStepValues.set([]);
    this.fieldTemplateMessage.set('');
    this.selectedFieldTemplate = null;
    this.fieldTemplateForm = this.emptyFieldTemplateForm();
    this.selectedTimetable = null;
    this.selectedTimetableActivity = null;
    this.activityForm = this.emptyTimetableActivity();
    this.timetableForm = { object_name: '', description: '', owner: '', fromDate: '', toDate: '', isSubtemplate: false, dataSteward: '', dataResponsible: '' };
    this.results.set([]);
    this.searched.set(false);
    this.selectedCaseId.set('');
    this.conversationRequest++;
    this.conversationDrafts.clear();
    this.conversationPosts.set([]);
    this.conversationError.set('');
    this.conversationVisible.set(false);
    this.openRecordIds.set(new Set());
    this.caseMode = 'view';
    this.recordMode = 'view';
    this.editingRecordId = '';
    this.caseForm = this.emptyCase();
    this.caseExtraValues = [];
    this.recordForm = this.emptyRecord();
    this.cancelDocument();
    this.editingDocument = null;
    this.editingDocumentName = '';
    this.documentMenu = null;
    this.relationForm = { sourceId: '', targetId: '', relationType: '' };
    this.selectedRelation = null;
    this.searchQuery = '';
    this.lastSearchQuery = '';
    this.newUsername = '';
    this.newFullName = '';
    this.newPassword = '';
    this.selectedUser = null;
    this.selectedValueList = null;
    this.listName = '';
    this.listDescription = '';
    this.listCode = '';
    this.listValue = '';
    this.openMenu = null;
    this.adminPanel = null;
    this.conversationVisible.set(false);
  }

  private async refresh(): Promise<void> {
    const currentUser = await this.request<CurrentUser>('/me');
    this.mustChangePassword.set(Boolean(currentUser.mustChangePassword));
    this.permissions.set(currentUser.webPermissions ?? currentUser.permissions);
    this.username.set(currentUser.username);
    sessionStorage.setItem('cassisUsername', currentUser.username);
    if (this.mustChangePassword()) return;

    const previousRecordCount = this.caseRecords().length;
    const [cases, records, documents, relations, valueListEntries, bindings, attributeDefinitions] = await Promise.all([
      this.request<Case[]>('/cases'),
      this.request<RecordItem[]>('/records'),
      this.request<DocumentItem[]>('/documents'),
      this.request<Relation[]>('/relations'),
      this.request<ValueListEntry[]>('/value-lists'),
      this.request<ValueListBindings>('/value-list-bindings'),
      this.request<AttributeDefinition[]>('/attribute-definitions'),
      this.loadAdminPresentations('searchResults', 'cassis_search_results'),
      this.loadAdminPresentations('records', 'base_record'),
      this.loadAdminPresentations('documents', 'base_document'),
      this.loadAdminPresentations('extraClass', 'case_extraclass'),
    ]);
    const listsByName: Record<string, string[]> = Object.create(null);
    for (const entry of valueListEntries) {
      (listsByName[entry.listName] ||= []).push(entry.value);
    }
    const valueLists: Record<string, string[]> = Object.create(null);
    for (const [field, listName] of Object.entries({ ...bindings.base_case, ...bindings.base_record, ...bindings.base_document })) {
      if (listsByName[listName]) valueLists[field] = listsByName[listName];
    }
    for (const values of Object.values(valueLists)) values.sort((a, b) => a.localeCompare(b, 'sv'));
    if (this.caseMode !== 'view' && Boolean(this.valueLists()['extraclass']) !== Boolean(valueLists['extraclass'])) {
      if (valueLists['extraclass']) {
        this.caseExtraValues = this.caseForm.extraclass.split('\n').map((value) => value.trim()).filter(Boolean);
      } else {
        this.caseForm.extraclass = this.caseExtraValues.join('\n');
      }
    }
    this.cases.set(cases);
    this.records.set(records);
    this.documents.set(documents);
    this.setRelations(relations, previousRecordCount);
    this.valueLists.set(valueLists);
    this.attributeDefinitions.set(attributeDefinitions);
    this.permissions.set(currentUser.webPermissions ?? currentUser.permissions);
    this.username.set(currentUser.username);
    sessionStorage.setItem('cassisUsername', currentUser.username);
  }

  private setRelations(relations: Relation[], previousRecordCount = this.caseRecords().length): void {
    this.relations.set(relations);
    if (!this.selectedCaseId()) return;
    const records = this.caseRecords();
    const visibleIds = new Set(records.map((record) => record.objectId));
    const openIds = new Set([...this.openRecordIds()].filter((id) => visibleIds.has(id)));
    if (previousRecordCount !== 1 && records.length === 1) openIds.add(records[0].objectId);
    this.openRecordIds.set(openIds);
  }

  protected can(permission: string): boolean {
    return this.permissions().includes(permission);
  }

  protected isMultiValueAttribute(objectType: string, attributeName: string): boolean {
    return this.attributeDefinitions().some((definition) => definition.objectType === objectType
      && definition.attributeName === attributeName && definition.isMultiValue);
  }

  protected get conversationDraft(): ConversationDraft {
    const caseId = this.selectedCaseId();
    let draft = this.conversationDrafts.get(caseId);
    if (!draft) {
      draft = { composing: false, newText: '', editingId: '', editingText: '' };
      this.conversationDrafts.set(caseId, draft);
    }
    return draft;
  }

  protected async loadConversation(caseId = this.selectedCaseId()): Promise<void> {
    if (!caseId || this.conversationSaving() || this.conversationLoading()) return;
    const requestId = ++this.conversationRequest;
    this.conversationLoading.set(true);
    try {
      const posts = await this.request<ConversationPost[]>(`/cases/${encodeURIComponent(caseId)}/conversation`);
      if (requestId === this.conversationRequest && caseId === this.selectedCaseId()) {
        this.conversationPosts.set(posts);
        this.conversationLoaded.set(true);
        this.conversationError.set('');
      }
    } catch (error) {
      if (requestId === this.conversationRequest && caseId === this.selectedCaseId()) {
        console.error('Could not load conversation:', error);
        this.conversationError.set(error instanceof Error ? error.message : 'Kunde inte läsa konversationen.');
      }
    } finally {
      if (requestId === this.conversationRequest) this.conversationLoading.set(false);
    }
  }

  protected editConversationPost(post: ConversationPost): void {
    if (!post.isOwn || !this.can('case:update')) return;
    const draft = this.conversationDraft;
    if (draft.editingId && draft.editingId !== post.id && draft.editingText.trim()
        && !confirm('Kasta osparade ändringar i inlägget?')) return;
    draft.editingId = post.id;
    draft.editingText = post.body;
  }

  protected async saveConversationPost(editing: boolean): Promise<void> {
    const caseId = this.selectedCaseId();
    const draft = this.conversationDraft;
    const body = editing ? draft.editingText : draft.newText;
    const postId = draft.editingId;
    if (!caseId || !body.trim() || (editing && !postId) || this.conversationSaving() || !this.can('case:update')) return;
    this.conversationRequest++;
    this.conversationLoading.set(false);
    this.conversationSaving.set(true);
    this.conversationError.set('');
    let saved = false;
    try {
      const path = `/cases/${encodeURIComponent(caseId)}/conversation${editing ? `/${encodeURIComponent(postId)}` : ''}`;
      await this.request<ConversationPost>(path, editing ? 'PUT' : 'POST', { body });
      saved = true;
      if (editing) {
        draft.editingId = '';
        draft.editingText = '';
      } else {
        draft.composing = false;
        draft.newText = '';
      }
    } catch (error) {
      console.error('Could not save conversation post:', error);
      if (caseId === this.selectedCaseId()) {
        this.conversationError.set(error instanceof Error ? error.message : 'Kunde inte spara inlägget.');
      }
    } finally {
      this.conversationSaving.set(false);
      if (saved || caseId !== this.selectedCaseId()) await this.loadConversation();
    }
  }

  private get valueListDraftChanged(): boolean {
    return this.selectedValueList
      ? this.listDescription !== this.selectedValueList.listDescription || Boolean(this.listCode || this.listValue)
      : Boolean(this.listName || this.listDescription);
  }

  private async loadValueListDefinitions(): Promise<void> {
    const definitions = await this.request<ValueListDefinition[]>('/value-list-definitions');
    this.listDefinitions.set(definitions);
    this.listDefinitionsLoaded.set(true);
    if (this.selectedValueList) {
      const current = definitions.find((list) => list.objectId === this.selectedValueList!.objectId);
      if (current) {
        const hasDraft = this.valueListDraftChanged;
        const description = hasDraft ? this.selectedValueList.listDescription : current.listDescription;
        this.selectedValueList = { ...current, listDescription: description };
        if (!hasDraft) this.listDescription = current.listDescription;
      }
    }
  }

  protected selectValueList(list: ValueListDefinition): void {
    if (this.selectedValueList?.objectId === list.objectId) return;
    if (this.valueListDraftChanged && !confirm('Kasta osparade ändringar i värdelistan?')) return;
    this.selectedValueList = list;
    this.listName = list.listName;
    this.listDescription = list.listDescription;
    this.listCode = '';
    this.listValue = '';
    this.valueListTab = 'values';
    this.valueListSearchDraft = '';
    this.valueListSearch = '';
    this.valueListSortKey = 'value';
    this.valueListSortDirection = 'asc';
    this.valueListMessage.set('');
  }

  protected newValueList(): void {
    if (this.valueListDraftChanged && !confirm('Kasta osparade ändringar i värdelistan?')) return;
    this.selectedValueList = null;
    this.listName = '';
    this.listDescription = '';
    this.listCode = '';
    this.listValue = '';
    this.valueListTab = 'values';
    this.valueListSearchDraft = '';
    this.valueListSearch = '';
    this.valueListMessage.set('');
  }

  protected async deleteValueList(): Promise<void> {
    const list = this.selectedValueList;
    if (!list || this.busy() || !confirm(`Ta bort värdelistan ${list.listName}?`)) return;
    await this.run(async () => {
      await this.request<void>(`/value-list-definitions/${list.objectId}`, 'DELETE');
      this.listDefinitions.set(this.listDefinitions().filter((item) => item.objectId !== list.objectId));
      this.selectedValueList = null;
      this.listName = '';
      this.listDescription = '';
      this.listCode = '';
      this.listValue = '';
      this.valueListTab = 'values';
      this.valueListSearchDraft = '';
      this.valueListSearch = '';
      this.valueListMessage.set(`Värdelistan ${list.listName} har tagits bort.`);
    });
  }

  protected selectValueListTab(tab: ValueListTab): void {
    this.valueListTab = tab;
  }

  protected searchValueList(): void {
    this.valueListSearch = this.valueListSearchDraft;
  }

  protected sortValueListBy(key: ValueListSortKey): void {
    if (this.valueListSortKey === key) {
      this.valueListSortDirection = this.valueListSortDirection === 'asc' ? 'desc' : 'asc';
      return;
    }
    this.valueListSortKey = key;
    this.valueListSortDirection = 'asc';
  }

  protected visibleValueListValues(list: ValueListDefinition): ValueListElement[] {
    const query = this.valueListSearch.trim().toLocaleLowerCase('sv');
    const direction = this.valueListSortDirection === 'asc' ? 1 : -1;
    return list.values
      .filter((entry) => !query || `${entry.code} ${entry.value}`.toLocaleLowerCase('sv').includes(query))
      .sort((left, right) => left[this.valueListSortKey].localeCompare(right[this.valueListSortKey], 'sv') * direction);
  }

  protected sortTable(table: string, key: string): void {
    const current = this.tableSorts[table];
    this.tableSorts = {
      ...this.tableSorts,
      [table]: {
        key,
        direction: current?.key === key && current.direction === 'asc' ? 'desc' : 'asc',
      },
    };
  }

  protected tableSortAria(table: string, key: string): 'none' | 'ascending' | 'descending' {
    const sort = this.tableSorts[table];
    if (!sort || sort.key !== key) return 'none';
    return sort.direction === 'asc' ? 'ascending' : 'descending';
  }

  protected tableSortIndicator(table: string, key: string): string {
    const sort = this.tableSorts[table];
    if (!sort || sort.key !== key) return '↕';
    return sort.direction === 'asc' ? '↑' : '↓';
  }

  protected sortedTableRows<T>(table: string, rows: readonly T[]): T[] {
    const sort = this.tableSorts[table];
    if (!sort) return [...rows];
    const direction = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((left, right) => {
      const leftRow = left as Record<string, unknown>;
      const rightRow = right as Record<string, unknown>;
      const leftValue = table === 'relations' && (sort.key === 'sourceId' || sort.key === 'targetId')
        ? this.objectLabel(String(leftRow[sort.key] ?? ''))
        : leftRow[sort.key];
      const rightValue = table === 'relations' && (sort.key === 'sourceId' || sort.key === 'targetId')
        ? this.objectLabel(String(rightRow[sort.key] ?? ''))
        : rightRow[sort.key];
      return this.compareTableValues(leftValue, rightValue) * direction;
    });
  }

  private filteredAdminRows<T>(table: string, rows: readonly T[], query: string, values: (row: T) => unknown[]): T[] {
    const normalized = query.trim().toLocaleLowerCase('sv');
    const filtered = normalized ? rows.filter((row) => values(row).some((value) =>
      String(value ?? '').toLocaleLowerCase('sv').includes(normalized))) : rows;
    return this.sortedTableRows(table, filtered);
  }

  protected visibleTimetables(): Timetable[] {
    return this.filteredAdminRows('timetables', this.timetables(), this.adminListSearch.timetables, (item) => [
      item.object_name, item.description, item.owner, item.fromDate, item.toDate,
      item.isSubtemplate === true ? 'Ja' : item.isSubtemplate === null ? '—' : '', item.dataSteward, item.dataResponsible,
    ]);
  }

  protected visibleRelations(): Relation[] {
    return this.filteredAdminRows('relations', this.relations(), this.adminListSearch.relations, (item) => [
      this.objectLabel(item.sourceId), this.objectLabel(item.targetId), item.objectTypes, item.relationType,
      item.automatic ? 'automatisk' : '',
    ]);
  }

  protected visibleFieldTemplates(): FieldTemplate[] {
    return this.filteredAdminRows('fieldTemplates', this.fieldTemplates(), this.adminListSearch.fieldTemplates, (item) => [
      item.object_name, item.description, item.processStep, item.isBlockingDistribution ? 'Ja' : '',
      item.roleCode, item.distributionGroupName,
    ]);
  }

  protected visibleGroups(): CassisGroup[] {
    return this.filteredAdminRows('groups', this.groups(), this.adminListSearch.groups, (item) => [
      item.name, item.administratorFullName, item.administratorUsername, item.description,
    ]);
  }

  protected visibleValueListDefinitions(): ValueListDefinition[] {
    return this.filteredAdminRows('valueLists', this.listDefinitions(), this.adminListSearch.valueLists, (item) => [
      item.listName, item.listDescription,
    ]);
  }

  protected sortedCaseExtraValues(): { value: string; index: number }[] {
    const rows = this.caseExtraValues.map((value, index) => ({ value, index }));
    const sort = this.tableSorts['extraClass'];
    if (!sort) return rows;
    const direction = sort.direction === 'asc' ? 1 : -1;
    return rows.sort((left, right) => this.compareTableValues(left[sort.key as 'value' | 'index'], right[sort.key as 'value' | 'index']) * direction);
  }

  private compareTableValues(left: unknown, right: unknown): number {
    if (left === right) return 0;
    if (left === null || left === undefined) return -1;
    if (right === null || right === undefined) return 1;
    if (typeof left === 'number' && typeof right === 'number') return left - right;
    return String(left).localeCompare(String(right), 'sv', { numeric: true, sensitivity: 'base' });
  }

  protected async saveValueList(): Promise<void> {
    this.valueListMessage.set('');
    await this.run(async () => {
      if (this.selectedValueList) {
        const updated = await this.request<{ objectId: string; listDescription: string }>(
          `/value-list-definitions/${this.selectedValueList.objectId}`, 'PUT', { listDescription: this.listDescription });
        this.selectedValueList = { ...this.selectedValueList, listDescription: updated.listDescription };
        this.listDefinitions.set(this.listDefinitions().map((list) =>
          list.objectId === updated.objectId ? { ...list, listDescription: updated.listDescription } : list));
        this.valueListMessage.set('Beskrivningen har sparats.');
      } else {
        const list = await this.request<ValueListDefinition>('/value-list-definitions', 'POST',
          { listName: this.listName, listDescription: this.listDescription });
        this.listDefinitions.set([...this.listDefinitions(), list].sort((a, b) => a.listName.localeCompare(b.listName, 'sv')));
        this.selectedValueList = list;
        this.listName = list.listName;
        this.listDescription = list.listDescription;
        this.valueListMessage.set('Värdelistan har skapats.');
      }
    });
  }

  protected async createTimetable(): Promise<void> {
    this.timetableMessage.set('');
    await this.run(async () => {
      const timetable = await this.request<Timetable>('/timetables', 'POST', this.timetableForm);
      this.timetables.update((items) => [...items, timetable]);
      this.timetableForm = { object_name: '', description: '', owner: '', fromDate: '', toDate: '', isSubtemplate: false, dataSteward: '', dataResponsible: '' };
      this.timetableMessage.set('Tidtabellen har skapats.');
    });
  }

  protected async selectTimetable(timetable: Timetable): Promise<void> {
    if (this.busy()) return;
    if (Object.values(this.timetableForm).some(Boolean) && !confirm('Kasta osparade ändringar i den nya tidtabellen?')) return;
    await this.run(async () => {
      const [activities, values, bindings, presentations] = await Promise.all([
        this.request<TimetableActivity[]>(`/timetables/${timetable.objectId}/entries`),
        this.request<ValueListEntry[]>('/value-lists'),
        this.request<ValueListBindings>('/value-list-bindings'),
        this.request<AttributePresentation[]>('/attribute-presentations?objectType=cassis_timetableentry_templates&viewKey=timetableActivities'),
      ]);
      this.tablePresentations.update((current) => ({ ...current, timetableActivities: presentations }));
      this.activityColumns = this.activityColumnsFromPresentations(presentations);
      const lists = bindings.cassis_timetableentry_templates;
      this.timetableActivityValues.set({
        roleCode: values.filter((value) => value.listName === lists.roleCode),
        externalCategory: values.filter((value) => value.listName === lists.externalCategory),
        timeTableActivityKeyCode: values.filter((value) => value.listName === lists.timeTableActivityKeyCode),
        timetableActivityTypeCode: values.filter((value) => value.listName === lists.timetableActivityTypeCode),
      });
      this.timetableActivities.set(activities);
      this.selectedTimetable = timetable;
      this.selectedTimetableActivity = null;
      this.timetableActivityEditorOpen = false;
      this.timetableForm = { object_name: '', description: '', owner: '', fromDate: '', toDate: '', isSubtemplate: false, dataSteward: '', dataResponsible: '' };
      this.timetableActivitySearch = '';
      this.timetableEditForm = { object_name: timetable.object_name, description: timetable.description, owner: timetable.owner,
        fromDate: timetable.fromDate, toDate: timetable.toDate || '', isSubtemplate: Boolean(timetable.isSubtemplate),
        dataSteward: timetable.dataSteward || '', dataResponsible: timetable.dataResponsible || '' };
      this.activityForm = this.emptyTimetableActivity();
      this.timetableMessage.set('');
    });
  }

  protected backToTimetables(): void {
    if (this.timetableDetailDraftChanged && !confirm('Kasta osparade ändringar i tidtabellen eller aktiviteten?')) return;
    this.selectedTimetable = null;
    this.selectedTimetableActivity = null;
    this.timetableActivityEditorOpen = false;
    this.timetableActivities.set([]);
    this.activityForm = this.emptyTimetableActivity();
    this.timetableMessage.set('');
  }

  private get timetableDetailDraftChanged(): boolean {
    const timetable = this.selectedTimetable;
    if (!timetable) return false;
    const edit = this.timetableEditForm;
    return edit.object_name !== timetable.object_name || edit.description !== timetable.description || edit.owner !== timetable.owner
      || edit.fromDate !== timetable.fromDate || edit.toDate !== (timetable.toDate || '')
      || edit.isSubtemplate !== Boolean(timetable.isSubtemplate) || edit.dataSteward !== (timetable.dataSteward || '')
      || edit.dataResponsible !== (timetable.dataResponsible || '')
      || Object.entries(this.activityForm).some(([key, value]) => value !== this.timetableActivityForm(this.selectedTimetableActivity)[key as keyof ReturnType<App['emptyTimetableActivity']>]);
  }

  protected async saveTimetable(): Promise<void> {
    const timetable = this.selectedTimetable;
    if (!timetable) return;
    this.timetableMessage.set('');
    await this.run(async () => {
      const updated = await this.request<Timetable>(`/timetables/${timetable.objectId}`, 'PUT', this.timetableEditForm);
      this.selectedTimetable = updated;
      this.timetables.update((items) => items.map((item) => item.objectId === updated.objectId ? updated : item));
      this.timetableActivities.update((items) => items.map((item) => ({ ...item, timeTableName: updated.object_name })));
      this.timetableMessage.set('Tidtabellen har sparats.');
    });
  }

  protected async deleteTimetable(): Promise<void> {
    const timetable = this.selectedTimetable;
    if (!timetable || this.busy() || !confirm(`Ta bort tidtabellen ${timetable.object_name}?`)) return;
    await this.run(async () => {
      await this.request<void>(`/timetables/${timetable.objectId}`, 'DELETE');
      this.timetables.update((items) => items.filter((item) => item.objectId !== timetable.objectId));
      this.selectedTimetable = null;
      this.selectedTimetableActivity = null;
      this.timetableActivityEditorOpen = false;
      this.timetableActivities.set([]);
      this.timetableEditForm = { object_name: '', description: '', owner: '', fromDate: '', toDate: '', isSubtemplate: false, dataSteward: '', dataResponsible: '' };
      this.activityForm = this.emptyTimetableActivity();
      this.timetableMessage.set(`Tidtabellen ${timetable.object_name} har tagits bort.`);
    });
  }

  protected async createTimetableActivity(): Promise<void> {
    const timetable = this.selectedTimetable;
    if (!timetable) return;
    this.timetableMessage.set('');
    await this.run(async () => {
      const activity = await this.request<TimetableActivity>(`/timetables/${timetable.objectId}/entries`, 'POST', this.activityForm);
      this.timetableActivities.update((items) => [...items, activity]);
      this.selectedTimetableActivity = null;
      this.timetableActivityEditorOpen = false;
      this.activityForm = this.emptyTimetableActivity();
      this.timetableMessage.set('Tidtabellsaktiviteten har skapats.');
    });
  }

  protected newTimetableActivity(): void {
    if (!this.selectedTimetable || this.busy()) return;
    if (this.timetableDetailDraftChanged && !confirm('Kasta osparade ändringar i tidtabellen eller aktiviteten?')) return;
    this.selectedTimetableActivity = null;
    this.activityForm = this.emptyTimetableActivity();
    this.timetableActivityEditorOpen = true;
    this.timetableMessage.set('');
  }

  protected selectTimetableActivity(activity: TimetableActivity): void {
    if (this.busy()) return;
    if (this.timetableDetailDraftChanged && !confirm('Kasta osparade ändringar i tidtabellen eller aktiviteten?')) return;
    this.selectedTimetableActivity = activity;
    this.activityForm = this.timetableActivityForm(activity);
    this.timetableActivityEditorOpen = true;
    this.timetableMessage.set('');
  }

  protected cancelTimetableActivityEdit(): void {
    if (this.timetableDetailDraftChanged && !confirm('Kasta osparade ändringar i aktiviteten?')) return;
    this.selectedTimetableActivity = null;
    this.activityForm = this.emptyTimetableActivity();
    this.timetableActivityEditorOpen = false;
    this.timetableMessage.set('');
  }

  protected async saveTimetableActivity(): Promise<void> {
    const timetable = this.selectedTimetable;
    const activity = this.selectedTimetableActivity;
    if (!timetable || !activity) return;
    this.timetableMessage.set('');
    await this.run(async () => {
      const updated = await this.request<TimetableActivity>(
        `/timetables/${timetable.objectId}/entries/${activity.objectId}`, 'PUT', this.activityForm,
      );
      this.timetableActivities.update((items) => items.map((item) => item.objectId === updated.objectId ? updated : item));
      this.selectedTimetableActivity = updated;
      this.activityForm = this.timetableActivityForm(updated);
      this.timetableMessage.set('Tidtabellsaktiviteten har sparats.');
    });
  }

  protected activityCell(activity: TimetableActivity, key: keyof TimetableActivity): string {
    const value = activity[key];
    if (key === 'isExternallyControlled') return value ? 'Ja' : 'Nej';
    if (key === 'subtemplateAnchor' && value) return this.timetables().find((item) => item.objectId === value)?.object_name || String(value);
    const option = this.timetableActivityValues()[key]?.find((item) => key === 'externalCategory' ? item.value === value : item.code === value);
    return option ? key === 'externalCategory' ? option.value : `${option.code} - ${option.value}` : value === null || value === '' ? '—' : String(value);
  }

  private activityColumnsFromPresentations(presentations: AttributePresentation[]): { key: keyof TimetableActivity; label: string }[] {
    const fallback = this.defaultActivityColumns.map((column) => ({
      ...column,
      label: this.activityColumnLabels[column.key] ?? column.label,
    }));
    return this.columnsFromPresentations(presentations, fallback);
  }

  protected get timetableActivitySearchPlaceholder(): string {
    return this.activityColumns.map((column) => column.label).join(', ');
  }

  protected visibleTimetableActivities(): TimetableActivity[] {
    const query = this.timetableActivitySearch.trim().toLocaleLowerCase('sv');
    const activities = this.timetableActivities().filter((activity) => !query || this.activityColumns.some((column) =>
      this.activityCell(activity, column.key).toLocaleLowerCase('sv').includes(query)));
    return this.sortedTableRows('timetableActivities', activities);
  }

  protected roleUserLabel(user: GroupUser): string {
    return user.fullName ? `${user.fullName} (${user.username})` : user.username;
  }

  protected visibleRoles(): RoleObject[] {
    const query = this.adminListSearch.roles.trim().toLocaleLowerCase('sv');
    return this.roles().filter((role) => !query || `${role.objectName} ${role.administratorFullName} ${role.description}`
      .toLocaleLowerCase('sv').includes(query));
  }

  protected async createRole(): Promise<void> {
    this.rolesMessage.set('');
    await this.run(async () => {
      const role = await this.request<RoleObject>('/roles', 'POST', this.roleForm);
      this.roles.update((items) => [...items, role].sort((a, b) => a.objectName.localeCompare(b.objectName, 'sv')));
      this.roleForm = { objectName: '', administratorId: '', description: '' };
      this.rolesMessage.set(`Rollen ${role.objectName} har skapats.`);
    });
  }

  protected async selectRole(role: RoleObject): Promise<void> {
    if (this.busy() || this.selectedRole?.objectId === role.objectId) return;
    await this.run(async () => {
      const members = await this.request<GroupUser[]>(`/roles/${role.objectId}/members`);
      this.selectedRole = role;
      this.roleMembers.set(members);
      this.roleEditForm = { administratorId: role.administratorId || '', description: role.description };
      this.roleMemberToAdd = '';
      this.roleTab = 'properties';
      this.rolesMessage.set('');
    });
  }

  protected backToRoles(): void {
    this.selectedRole = null;
    this.roleMembers.set([]);
    this.roleMemberToAdd = '';
    this.roleEditForm = { administratorId: '', description: '' };
  }

  protected async saveRole(): Promise<void> {
    const role = this.selectedRole;
    if (!role) return;
    await this.run(async () => {
      const updated = await this.request<RoleObject>(`/roles/${role.objectId}`, 'PUT', this.roleEditForm);
      this.selectedRole = updated;
      this.roles.update((items) => items.map((item) => item.objectId === updated.objectId ? updated : item));
      this.rolesMessage.set(`Rollen ${updated.objectName} har sparats.`);
    });
  }

  protected availableRoleMembers(): GroupUser[] {
    const memberIds = new Set(this.roleMembers().map((member) => member.id));
    return this.roleUsers().filter((user) => !memberIds.has(user.id));
  }

  protected selectRoleMember(userId: string): void {
    this.roleMemberToAdd = userId;
  }

  protected async addRoleMember(): Promise<void> {
    const role = this.selectedRole;
    if (!role || !this.roleMemberToAdd || this.busy()) return;
    await this.run(async () => {
      const member = await this.request<GroupUser>(`/roles/${role.objectId}/members`, 'POST', { userId: this.roleMemberToAdd });
      this.roleMembers.update((items) => [...items, member].sort((a, b) => this.roleUserLabel(a).localeCompare(this.roleUserLabel(b), 'sv')));
      this.roleMemberToAdd = '';
      this.rolesMessage.set(`${this.roleUserLabel(member)} har lagts till i rollen.`);
    });
  }

  protected async removeRoleMember(member: GroupUser): Promise<void> {
    const role = this.selectedRole;
    if (!role || this.busy() || !confirm(`Ta bort ${this.roleUserLabel(member)} från rollen?`)) return;
    await this.run(async () => {
      await this.request<void>(`/roles/${role.objectId}/members/${member.id}`, 'DELETE');
      this.roleMembers.update((items) => items.filter((item) => item.id !== member.id));
      this.rolesMessage.set(`${this.roleUserLabel(member)} har tagits bort från rollen.`);
    });
  }

  private emptyGroupForm() {
    return { name: '', administratorId: '', description: '' };
  }

  private get groupDraftChanged(): boolean {
    if (!this.selectedGroup) return Boolean(this.groupForm.name || this.groupForm.administratorId || this.groupForm.description);
    return this.groupEditForm.administratorId !== this.selectedGroup.administratorId
      || this.groupEditForm.description !== this.selectedGroup.description;
  }

  protected groupUserLabel(user: GroupUser): string {
    return user.fullName ? `${user.fullName} (${user.username})` : user.username;
  }

  protected async createGroup(): Promise<void> {
    this.groupMessage.set('');
    await this.run(async () => {
      const group = await this.request<CassisGroup>('/groups', 'POST', this.groupForm);
      this.groups.update((items) => [...items, group].sort((a, b) => a.name.localeCompare(b.name, 'sv')));
      this.groupForm = this.emptyGroupForm();
      this.groupMessage.set(`Gruppen ${group.name} har skapats.`);
    });
  }

  protected async selectGroup(group: CassisGroup): Promise<void> {
    if (this.busy() || this.selectedGroup?.objectId === group.objectId) return;
    if (this.groupDraftChanged && !confirm('Kasta osparade gruppändringar?')) return;
    await this.run(async () => {
      const members = await this.request<GroupUser[]>(`/groups/${group.objectId}/members`);
      this.selectedGroup = group;
      this.groupMembers.set(members);
      this.groupEditForm = { administratorId: group.administratorId, description: group.description };
      this.groupMemberToAdd = '';
      this.groupTab = 'properties';
      this.groupMessage.set('');
    });
  }

  protected backToGroups(): void {
    if (this.groupDraftChanged && !confirm('Kasta osparade gruppändringar?')) return;
    this.selectedGroup = null;
    this.groupMembers.set([]);
    this.groupMemberToAdd = '';
    this.groupEditForm = { administratorId: '', description: '' };
    this.groupMessage.set('');
  }

  protected async saveGroup(): Promise<void> {
    const group = this.selectedGroup;
    if (!group) return;
    this.groupMessage.set('');
    await this.run(async () => {
      const updated = await this.request<CassisGroup>(`/groups/${group.objectId}`, 'PUT', this.groupEditForm);
      this.selectedGroup = updated;
      this.groups.update((items) => items.map((item) => item.objectId === updated.objectId ? updated : item));
      this.groupMessage.set(`Gruppen ${updated.name} har sparats.`);
    });
  }

  protected async deleteGroup(): Promise<void> {
    const group = this.selectedGroup;
    if (!group || this.busy() || !confirm(`Ta bort gruppen ${group.name}?`)) return;
    await this.run(async () => {
      await this.request<void>(`/groups/${group.objectId}`, 'DELETE');
      this.groups.update((items) => items.filter((item) => item.objectId !== group.objectId));
      this.selectedGroup = null;
      this.groupMembers.set([]);
      this.groupMemberToAdd = '';
      this.groupEditForm = { administratorId: '', description: '' };
      this.groupForm = { name: '', administratorId: '', description: '' };
      this.groupMessage.set(`Gruppen ${group.name} har tagits bort.`);
    });
  }

  protected async addGroupMember(): Promise<void> {
    const group = this.selectedGroup;
    if (!group || !this.groupMemberToAdd || this.busy()) return;
    this.groupMessage.set('');
    await this.run(async () => {
      const member = await this.request<GroupUser>(`/groups/${group.objectId}/members`, 'POST', { userId: this.groupMemberToAdd });
      this.groupMembers.update((items) => [...items, member].sort((a, b) => this.groupUserLabel(a).localeCompare(this.groupUserLabel(b), 'sv')));
      this.groupMemberToAdd = '';
      this.groupMessage.set(`${this.groupUserLabel(member)} har lagts till i gruppen.`);
    });
  }

  protected selectGroupMember(userId: string): void {
    this.groupMemberToAdd = userId;
  }

  protected async removeGroupMember(member: GroupUser): Promise<void> {
    const group = this.selectedGroup;
    if (!group || this.busy() || !confirm(`Ta bort ${this.groupUserLabel(member)} från gruppen?`)) return;
    this.groupMessage.set('');
    await this.run(async () => {
      await this.request<void>(`/groups/${group.objectId}/members/${member.id}`, 'DELETE');
      this.groupMembers.update((items) => items.filter((item) => item.id !== member.id));
      this.groupMessage.set(`${this.groupUserLabel(member)} har tagits bort från gruppen.`);
    });
  }

  protected availableGroupMembers(): GroupUser[] {
    const memberIds = new Set(this.groupMembers().map((member) => member.id));
    return this.groupUsers().filter((user) => !memberIds.has(user.id));
  }

  private emptyFieldTemplateForm() {
    return { object_name: '', description: '', processStep: '', isBlockingDistribution: false, roleCode: '', distributionGroup: '' };
  }

  private get fieldTemplateDraftChanged(): boolean {
    if (!this.selectedFieldTemplate) {
      return Boolean(this.fieldTemplateForm.object_name || this.fieldTemplateForm.description || this.fieldTemplateForm.processStep
        || this.fieldTemplateForm.isBlockingDistribution || this.fieldTemplateForm.roleCode
        || this.fieldTemplateForm.distributionGroup);
    }
    const original = this.selectedFieldTemplate;
    return this.fieldTemplateForm.object_name !== original.object_name || this.fieldTemplateForm.description !== original.description
      || this.fieldTemplateForm.processStep !== original.processStep
      || this.fieldTemplateForm.isBlockingDistribution !== original.isBlockingDistribution
      || this.fieldTemplateForm.roleCode !== original.roleCode || this.fieldTemplateForm.distributionGroup !== original.distributionGroup;
  }

  protected selectFieldTemplate(template: FieldTemplate): void {
    if (this.busy() || this.selectedFieldTemplate?.objectId === template.objectId) return;
    if (this.fieldTemplateDraftChanged && !confirm('Kasta osparade områdesmalländringar?')) return;
    this.selectedFieldTemplate = template;
    this.fieldTemplateForm = {
      object_name: template.object_name, description: template.description, processStep: template.processStep,
      isBlockingDistribution: template.isBlockingDistribution,
      roleCode: template.roleCode, distributionGroup: template.distributionGroup,
    };
    this.fieldTemplateMessage.set('');
  }

  protected newFieldTemplate(): void {
    if (this.fieldTemplateDraftChanged && !confirm('Kasta osparade områdesmalländringar?')) return;
    this.selectedFieldTemplate = null;
    this.fieldTemplateForm = this.emptyFieldTemplateForm();
    this.fieldTemplateMessage.set('');
  }

  protected async saveFieldTemplate(): Promise<void> {
    const previous = this.selectedFieldTemplate;
    this.fieldTemplateMessage.set('');
    await this.run(async () => {
      const template = await this.request<FieldTemplate>(previous ? `/field-templates/${previous.objectId}` : '/field-templates',
        previous ? 'PUT' : 'POST', this.fieldTemplateForm);
      this.fieldTemplates.set([...this.fieldTemplates().filter((item) => item.objectId !== template.objectId), template]
        .sort((a, b) => a.object_name.localeCompare(b.object_name, 'sv')));
      if (previous) {
        this.selectedFieldTemplate = template;
        this.fieldTemplateForm = {
          object_name: template.object_name, description: template.description, processStep: template.processStep,
          isBlockingDistribution: template.isBlockingDistribution,
          roleCode: template.roleCode, distributionGroup: template.distributionGroup,
        };
      } else {
        this.fieldTemplateForm = this.emptyFieldTemplateForm();
      }
      this.fieldTemplateMessage.set(`Områdesmallen ${template.object_name} har ${previous ? 'sparats' : 'skapats'}.`);
    });
  }

  protected async deleteFieldTemplate(): Promise<void> {
    const template = this.selectedFieldTemplate;
    if (!template || this.busy() || !confirm(`Ta bort områdesmallen ${template.object_name}?`)) return;
    await this.run(async () => {
      await this.request<void>(`/field-templates/${template.objectId}`, 'DELETE');
      this.fieldTemplates.set(this.fieldTemplates().filter((item) => item.objectId !== template.objectId));
      this.selectedFieldTemplate = null;
      this.fieldTemplateForm = this.emptyFieldTemplateForm();
      this.fieldTemplateMessage.set(`Områdesmallen ${template.object_name} har tagits bort.`);
    });
  }

  protected async addListValue(): Promise<void> {
    const list = this.selectedValueList;
    if (!list) return;
    const fieldsWithFreeText = list.boundFields.filter((field) => field !== 'base_document.documentType');
    if (!list.values.length && fieldsWithFreeText.length &&
        !confirm(`Listan används av ${fieldsWithFreeText.join(', ')}. Det första värdet aktiverar validering och befintliga värden utanför listan måste ändras innan objekten kan sparas. Fortsätta?`)) return;
    this.valueListMessage.set('');
    await this.run(async () => {
      const value = await this.request<ValueListElement>(`/value-list-definitions/${list.objectId}/values`, 'POST', {
        code: this.listCode, value: this.listValue,
      });
      const updated = { ...list, values: [...list.values, value].sort((a, b) => a.value.localeCompare(b.value, 'sv')) };
      this.selectedValueList = updated;
      this.listDefinitions.set(this.listDefinitions().map((entry) => entry.objectId === list.objectId ? updated : entry));
      this.listCode = '';
      this.listValue = '';
      this.valueListMessage.set(value.supported ? 'Värdet har lagts till.' : 'Värdet har lagts till, men rollen kan inte användas förrän rättigheter har definierats.');
      await this.refresh();
    });
  }

  private async loadUsers(): Promise<void> {
    this.users.set((await this.request<ManagedUser[]>('/users')).sort((a, b) => a.username.localeCompare(b.username, 'sv')));
    this.usersLoaded.set(true);
  }

  private get userDraftChanged(): boolean {
    if (!this.selectedUser) return Boolean(this.newUsername || this.newFullName || this.newPassword || this.newUserMustChangePassword);
    return this.newUsername !== this.selectedUser.username || this.newFullName !== this.selectedUser.fullName || Boolean(this.newPassword)
      || this.newUserMustChangePassword !== Boolean(this.selectedUser.mustChangePassword)
  }

  protected selectUser(user: ManagedUser): void {
    if (this.selectedUser?.id === user.id) return;
    if (this.userDraftChanged && !confirm('Kasta osparade ändringar i användarformuläret?')) return;
    this.selectedUser = user;
    this.newUsername = user.username;
    this.newFullName = user.fullName;
    this.newPassword = '';
    this.newUserMustChangePassword = Boolean(user.mustChangePassword);
    this.userMessage.set('');
  }

  protected newUser(): void {
    if (this.userDraftChanged && !confirm('Kasta osparade ändringar i användarformuläret?')) return;
    this.resetUserForm();
    this.userMessage.set('');
  }

  private resetUserForm(): void {
    this.selectedUser = null;
    this.newUsername = '';
    this.newFullName = '';
    this.newPassword = '';
    this.newUserMustChangePassword = false;
  }

  protected async saveUser(): Promise<void> {
    this.userMessage.set('');
    await this.run(async () => {
      const previous = this.selectedUser;
      const body = {
        username: this.newUsername.trim(),
        fullName: this.newFullName.trim(),
        ...(this.newUserMustChangePassword || (previous && Boolean(previous.mustChangePassword) !== this.newUserMustChangePassword)
          ? { mustChangePassword: this.newUserMustChangePassword } : {}),
        ...(this.newPassword ? { password: this.newPassword } : {}),
      };
      const user = await this.request<ManagedUser>(previous ? `/users/${previous.id}` : '/users', previous ? 'PUT' : 'POST', body);
      this.newPassword = '';
      this.users.set([...this.users().filter((item) => item.id !== user.id), user]
        .sort((a, b) => a.username.localeCompare(b.username, 'sv')));
      if (previous) {
        this.selectedUser = user;
        this.newUsername = user.username;
        this.newFullName = user.fullName;
        this.newUserMustChangePassword = Boolean(user.mustChangePassword);
      } else {
        this.resetUserForm();
      }
      this.userMessage.set(`Användaren ${user.username} har ${previous ? 'ändrats' : 'skapats'}.`);
      if (previous?.username === this.username()) {
        const current = await this.request<CurrentUser>('/me');
        this.username.set(current.username);
        sessionStorage.setItem('cassisUsername', current.username);
        this.permissions.set(current.webPermissions ?? current.permissions);
        if (!this.can('user:create')) {
          this.adminPanel = null;
          this.users.set([]);
          this.resetUserForm();
        }
      }
    });
  }

  protected async changeRequiredPassword(): Promise<void> {
    if (this.changePassword !== this.changePasswordConfirm) {
      this.error.set('Lösenorden är inte lika.');
      return;
    }
    await this.run(async () => {
      await this.request<{ mustChangePassword: boolean }>('/auth/change-password', 'POST', { password: this.changePassword });
      this.changePassword = '';
      this.changePasswordConfirm = '';
      this.mustChangePassword.set(false);
      await this.refresh();
    });
  }

  protected async saveBulkUsers(): Promise<void> {
    this.userMessage.set('');
    const users = this.bulkUsersText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
      const parts = line.split('|').map((part) => part.trim());
      if (parts.length !== 2) throw new Error(`Rad ${index + 1}: använd formatet användarnamn | fullständigt namn`);
      return { username: parts[0], fullName: parts[1] };
    });
    await this.run(async () => {
      const created = await this.request<ManagedUser[]>('/users/bulk', 'POST', {
        defaultPassword: this.bulkDefaultPassword,
        users,
      });
      this.users.set([...this.users(), ...created].sort((a, b) => a.username.localeCompare(b.username, 'sv')));
      this.bulkUsersText = '';
      this.bulkDefaultPassword = '';
      this.userMessage.set(`${created.length} användare har skapats och måste byta lösenord vid första inloggning.`);
    });
  }

  protected visibleUsers(): ManagedUser[] {
    const query = this.userSearch.trim().toLocaleLowerCase('sv');
    return this.sortedTableRows('users', this.users().filter((user) =>
      !query || `${user.username} ${user.fullName} ${user.roles.join(' ')}`.toLocaleLowerCase('sv').includes(query)));
  }

  protected async deleteListedUser(user: ManagedUser): Promise<void> {
    if (!user || user.username === this.username() || !confirm(`Ta bort användaren ${user.username}?`)) return;
    await this.run(async () => {
      await this.request<void>(`/users/${user.id}`, 'DELETE');
      this.users.set(this.users().filter((item) => item.id !== user.id));
      if (this.selectedUser?.id === user.id) this.resetUserForm();
      this.userMessage.set(`Användaren ${user.username} har tagits bort.`);
    });
  }

  protected async deleteUser(): Promise<void> {
    const user = this.selectedUser;
    if (!user || !confirm(`Ta bort användaren ${user.username}?`)) return;
    await this.run(async () => {
      await this.request<void>(`/users/${user.id}`, 'DELETE');
      this.users.set(this.users().filter((item) => item.id !== user.id));
      this.resetUserForm();
      this.userMessage.set(`Användaren ${user.username} har tagits bort.`);
    });
  }

  private async refreshSearch(): Promise<void> {
    if (this.searched()) {
      this.results.set(await this.request<SearchResult[]>(`/search?q=${encodeURIComponent(this.lastSearchQuery)}`));
    }
  }

  protected selectResult(result: SearchResult): void {
    if (this.busy()) return;
    if (!this.confirmDiscardCaseDraft()) return;
    if (this.caseMode !== 'view') this.cancelCase();
    if (this.editing) return;
    this.error.set('');
    if (result.objectType === 'base_case') {
      const item = this.cases().find((entry) => entry.objectId === result.objectId);
      if (item) {
        this.selectCase(item);
        return;
      }
    } else if (result.objectType === 'base_record') {
      const item = this.records().find((entry) => entry.objectId === result.objectId);
      if (item && this.cases().some((entry) => entry.objectId === item.caseId)) {
        this.selectRecord(item);
        return;
      }
    } else if (result.objectType === 'base_document') {
      const document = this.documents().find((entry) => entry.objectId === result.objectId);
      const item = this.records().find((entry) => entry.objectId === document?.recordId);
      if (item && this.cases().some((entry) => entry.objectId === item.caseId)) {
        this.selectRecord(item);
        return;
      }
    }
    this.error.set('Objektet eller dess ärende kunde inte hittas. Sök igen för att uppdatera listan.');
  }

  protected selectCase(item: Case): void {
    this.selectedCaseId.set(item.objectId);
    const records = this.caseRecords();
    this.openRecordIds.set(new Set(records.length === 1 ? [records[0].objectId] : []));
  }

  protected selectRecord(item: RecordItem): void {
    const openIds = this.selectedCaseId() === item.caseId ? new Set(this.openRecordIds()) : new Set<string>();
    openIds.add(item.objectId);
    this.selectedCaseId.set(item.caseId);
    this.openRecordIds.set(openIds);
  }

  protected toggleRecord(item: RecordItem): void {
    const openIds = new Set(this.openRecordIds());
    if (openIds.has(item.objectId)) {
      openIds.delete(item.objectId);
    } else {
      openIds.add(item.objectId);
    }
    this.openRecordIds.set(openIds);
  }

  protected newCase(): void {
    this.caseForm = this.emptyCase();
    this.caseExtraValues = [];
    this.caseMode = 'create';
  }

  protected editCase(item: Case): void {
    this.caseForm = {
      diaryNumber: item.diaryNumber,
      classification: item.classification,
      caseSentence: item.caseSentence,
      extraclass: item.extraclass.join('\n'),
    };
    this.caseExtraValues = [...item.extraclass];
    this.caseMode = 'edit';
  }

  protected addExtraClass(select: HTMLSelectElement): void {
    if (select.value) this.caseExtraValues.push(select.value);
    select.value = '';
  }

  protected removeExtraClass(index: number): void {
    this.caseExtraValues.splice(index, 1);
  }

  protected cancelCase(): void {
    this.caseMode = 'view';
    this.caseForm = this.emptyCase();
    this.caseExtraValues = [];
  }

  protected async saveCase(): Promise<void> {
    await this.run(async () => {
      const body = {
        ...this.caseForm,
        extraclass: this.valueLists()['extraclass']
          ? this.caseExtraValues
          : this.caseForm.extraclass.split('\n').map((value) => value.trim()).filter(Boolean),
      };
      const item = await this.request<Case>(this.caseMode === 'edit' ? `/cases/${this.selectedCaseId()}` : '/cases',
        this.caseMode === 'edit' ? 'PUT' : 'POST', body);
      const creating = this.caseMode === 'create';
      this.cancelCase();
      await this.refresh();
      if (creating) {
        this.selectedCaseId.set(item.objectId);
        this.openRecordIds.set(new Set());
      }
      await this.refreshSearch();
    });
  }

  protected async deleteCase(item: Case): Promise<void> {
    if (!confirm('Ta bort ärendet och de handlingar som tillhör det? Manuellt kopplade handlingar från andra ärenden tas inte bort.')) return;
    await this.run(async () => {
      await this.request(`/cases/${item.objectId}`, 'DELETE');
      this.conversationDrafts.delete(item.objectId);
      this.selectedCaseId.set('');
      this.openRecordIds.set(new Set());
      await this.refresh();
      await this.refreshSearch();
    });
  }

  protected newRecord(): void {
    this.recordForm = { ...this.emptyRecord(), caseId: this.selectedCaseId() };
    this.recordMode = 'create';
  }

  protected editRecord(item: RecordItem): void {
    this.recordForm = { caseId: item.caseId, name: item.name, description: item.description, recordType: item.recordType };
    this.editingRecordId = item.objectId;
    this.recordMode = 'edit';
  }

  protected cancelRecord(): void {
    this.recordMode = 'view';
    this.editingRecordId = '';
    this.recordForm = this.emptyRecord();
  }

  protected async saveRecord(): Promise<void> {
    await this.run(async () => {
      const editing = this.recordMode === 'edit';
      const item = await this.request<RecordItem>(this.recordMode === 'edit' ? `/records/${this.editingRecordId}` : '/records',
        this.recordMode === 'edit' ? 'PUT' : 'POST', this.recordForm);
      this.cancelRecord();
      await this.refresh();
      if (editing && this.caseRecords().some((record) => record.objectId === item.objectId)) {
        this.openRecordIds.set(new Set([...this.openRecordIds(), item.objectId]));
      } else {
        this.selectRecord(item);
      }
      await this.refreshSearch();
    });
  }

  protected async deleteRecord(item: RecordItem): Promise<void> {
    if (!confirm('Ta bort handlingen? Den tas även bort från andra ärenden där den är kopplad.')) return;
    await this.run(async () => {
      await this.request(`/records/${item.objectId}`, 'DELETE');
      const openIds = new Set(this.openRecordIds());
      openIds.delete(item.objectId);
      this.openRecordIds.set(openIds);
      await this.refresh();
      await this.refreshSearch();
    });
  }

  protected documentsFor(recordId: string): DocumentItem[] {
    return this.documents().filter((document) => document.recordId === recordId);
  }

  protected showDocumentMenu(event: MouseEvent, item: DocumentItem): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.busy() || this.editing) return;
    const target = event.currentTarget;
    const rect = target instanceof HTMLElement ? target.getBoundingClientRect() : null;
    const x = event.clientX || rect?.left || 0;
    const y = event.clientY || rect?.bottom || 0;
    this.documentMenu = {
      item,
      x: Math.max(0, Math.min(x, window.innerWidth - 210)),
      y: Math.max(0, Math.min(y, window.innerHeight - 190)),
    };
    setTimeout(() => document.querySelector<HTMLButtonElement>('.document-menu button:not(:disabled)')?.focus());
  }

  protected documentMenuKeydown(event: KeyboardEvent): void {
    if (!(event.currentTarget instanceof HTMLElement)) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('.document-menu-trigger')?.focus();
      this.documentMenu = null;
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    if (!buttons.length) return;
    const index = buttons.findIndex((button) => button === document.activeElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : event.key === 'ArrowDown' ? (index + 1) % buttons.length : (index - 1 + buttons.length) % buttons.length;
    buttons[next].focus();
  }

  protected editDocument(item: DocumentItem): void {
    this.documentMenu = null;
    this.editingDocument = item;
    this.editingDocumentName = item.name;
  }

  protected cancelDocumentEdit(): void {
    this.editingDocument = null;
    this.editingDocumentName = '';
  }

  protected async saveDocumentEdit(): Promise<void> {
    const item = this.editingDocument;
    if (!item) return;
    await this.run(async () => {
      const updated = await this.request<{ objectId: string; name: string }>(`/documents/${item.objectId}`, 'PUT',
        { name: this.editingDocumentName });
      this.documents.update((documents) => documents.map((document) =>
        document.objectId === updated.objectId ? { ...document, name: updated.name } : document));
      this.cancelDocumentEdit();
      await this.refreshSearch();
    });
  }

  protected openDocument(item: DocumentItem): void {
    this.documentMenu = null;
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = `/api/documents/${encodeURIComponent(item.objectId)}/open`;
    form.target = '_blank';
    form.rel = 'noopener noreferrer';
    const token = document.createElement('input');
    token.type = 'hidden';
    token.name = 'token';
    token.value = this.token;
    form.appendChild(token);
    document.body.appendChild(form);
    try {
      form.submit();
    } finally {
      form.remove();
    }
  }

  protected async downloadDocument(item: DocumentItem): Promise<void> {
    this.documentMenu = null;
    await this.run(async () => {
      const response = await fetch(`/api/documents/${encodeURIComponent(item.objectId)}/content`, {
        headers: { Authorization: `Bearer ${this.token}` },
      });
      if (!response.ok) {
        if (response.status === 401) this.clearSession();
        const payload: { error?: string } = await response.json();
        throw new Error(payload.error || `HTTP ${response.status}`);
      }
      const name = item.originalFilename || this.legacyDocumentFilename(item);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }

  private legacyDocumentFilename(item: DocumentItem): string {
    const name = item.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'dokument';
    return name.toLowerCase().endsWith(`.${item.filetype.toLowerCase()}`) ? name : `${name}.${item.filetype}`;
  }

  protected async deleteDocument(item: DocumentItem): Promise<void> {
    this.documentMenu = null;
    if (!confirm(`Ta bort dokumentet ${item.name}? Filen tas också bort.`)) return;
    await this.run(async () => {
      await this.request(`/documents/${item.objectId}`, 'DELETE');
      this.documents.update((documents) => documents.filter((document) => document.objectId !== item.objectId));
      await this.refreshSearch();
    });
  }

  protected importDocument(item: RecordItem): void {
    this.documentRecordId = item.objectId;
    this.documentName = '';
    this.documentType = '';
    this.documentFile = null;
    this.documentFileError = '';
    this.documentDragging = false;
  }

  protected selectDocumentFile(input: HTMLInputElement): void {
    this.setDocumentFiles(Array.from(input.files ?? []), input);
  }

  protected dragOverDocument(event: DragEvent): void {
    event.preventDefault();
    if (!this.busy()) this.documentDragging = true;
  }

  protected dragLeaveDocument(event: DragEvent): void {
    if (event.currentTarget instanceof HTMLElement && event.relatedTarget instanceof Node
        && event.currentTarget.contains(event.relatedTarget)) return;
    this.documentDragging = false;
  }

  protected dropDocument(event: DragEvent, input: HTMLInputElement): void {
    event.preventDefault();
    this.documentDragging = false;
    if (this.busy()) return;
    input.value = '';
    this.setDocumentFiles(Array.from(event.dataTransfer?.files ?? []), input);
  }

  private setDocumentFiles(files: File[], input: HTMLInputElement): void {
    this.documentFile = null;
    this.documentFileError = '';
    if (!files.length) {
      input.value = '';
      this.documentFileError = 'Välj eller släpp en fil.';
    } else if (files.length > 1) {
      input.value = '';
      this.documentFileError = 'Välj bara en fil åt gången.';
    } else if (!/\.(pdf|docx|xlsx|png|jpg)$/i.test(files[0].name)) {
      input.value = '';
      this.documentFileError = 'Filtypen stöds inte. Välj PDF, DOCX, XLSX, PNG eller JPG.';
    } else if (files[0].size > 25 * 1024 * 1024) {
      input.value = '';
      this.documentFileError = 'Filen får vara högst 25 MiB.';
    } else {
      this.documentFile = files[0];
    }
  }

  protected cancelDocument(): void {
    this.documentRecordId = '';
    this.documentName = '';
    this.documentType = '';
    this.documentFile = null;
    this.documentFileError = '';
    this.documentDragging = false;
  }

  protected async saveDocument(): Promise<void> {
    const file = this.documentFile;
    if (!file || !this.documentRecordId) return;
    await this.run(async () => {
      if (file.size > 25 * 1024 * 1024) throw new Error('Filen får vara högst 25 MiB.');
      const body = new FormData();
      body.append('file', file);
      body.append('name', this.documentName);
      body.append('documentType', this.documentType);
      const document = await this.request<DocumentItem>(`/records/${this.documentRecordId}/documents`, 'POST', body);
      this.documents.update((documents) => [document, ...documents]);
      this.cancelDocument();
      await this.refreshSearch();
    });
  }

  private get relationDraftChanged(): boolean {
    if (!this.selectedRelation) return Boolean(this.relationForm.sourceId || this.relationForm.targetId || this.relationForm.relationType);
    return this.relationForm.sourceId !== this.selectedRelation.sourceId
      || this.relationForm.targetId !== this.selectedRelation.targetId
      || this.relationForm.relationType !== this.selectedRelation.relationType;
  }

  protected selectRelation(relation: Relation): void {
    if (this.selectedRelation?.id === relation.id) return;
    if (this.relationDraftChanged && !confirm('Kasta osparade ändringar i relationsformuläret?')) return;
    this.selectedRelation = relation;
    this.relationForm = { sourceId: relation.sourceId, targetId: relation.targetId, relationType: relation.relationType };
    this.relationMessage.set('');
  }

  protected newRelation(): void {
    if (this.relationDraftChanged && !confirm('Kasta osparade ändringar i relationsformuläret?')) return;
    this.resetRelationForm();
    this.relationMessage.set('');
  }

  private resetRelationForm(): void {
    this.selectedRelation = null;
    this.relationForm = { sourceId: '', targetId: '', relationType: '' };
  }

  protected knownObject(objectId: string): boolean {
    return this.cases().some((item) => item.objectId === objectId)
      || this.records().some((item) => item.objectId === objectId)
      || this.relationRoles().some((item) => item.objectId === objectId)
      || this.relationUsers().some((item) => item.id === objectId)
      || this.groups().some((item) => item.objectId === objectId);
  }

  protected manualCaseRelations(item: RecordItem): Relation[] {
    return this.relations().filter((relation) =>
      !relation.automatic && relation.sourceId === this.selectedCaseId() && relation.targetId === item.objectId);
  }

  protected recordCaseNumber(item: RecordItem): string {
    return this.cases().find((caseItem) => caseItem.objectId === item.caseId)?.diaryNumber || '—';
  }

  protected async unlinkRecord(relation: Relation): Promise<void> {
    if (this.editing || relation.automatic) return;
    const editingRelation = this.selectedRelation?.id === relation.id && this.relationDraftChanged;
    const message = editingRelation
      ? 'Ta bort kopplingen och kasta osparade ändringar i relationsformuläret?'
      : 'Ta bort kopplingen? Handlingen finns kvar i sitt ursprungliga ärende.';
    if (!confirm(message)) return;
    await this.run(async () => {
      await this.request<void>(`/relations/${relation.id}`, 'DELETE');
      this.setRelations(this.relations().filter((item) => item.id !== relation.id));
      if (this.selectedRelation?.id === relation.id) this.resetRelationForm();
    });
  }

  protected async saveRelation(): Promise<void> {
    if (this.editing || this.selectedRelation?.automatic) return;
    this.relationMessage.set('');
    await this.run(async () => {
      const previous = this.selectedRelation;
      const relation = await this.request<Relation>(previous ? `/relations/${previous.id}` : '/relations',
        previous ? 'PUT' : 'POST', this.relationForm);
      this.setRelations([...this.relations().filter((item) => item.id !== relation.id), relation]);
      if (previous) {
        this.selectedRelation = relation;
        this.relationForm = { sourceId: relation.sourceId, targetId: relation.targetId, relationType: relation.relationType };
      } else {
        this.resetRelationForm();
      }
      this.relationMessage.set(`Relationen har ${previous ? 'ändrats' : 'skapats'}.`);
    });
  }

  protected async deleteRelation(): Promise<void> {
    const relation = this.selectedRelation;
    if (!relation || relation.automatic || this.editing) return;
    if (!confirm('Ta bort relationen?')) return;
    await this.run(async () => {
      await this.request(`/relations/${relation.id}`, 'DELETE');
      this.setRelations(this.relations().filter((item) => item.id !== relation.id));
      this.resetRelationForm();
      this.relationMessage.set('Relationen har tagits bort.');
    });
  }

  protected objectLabel(objectId: string): string {
    const group = this.groups().find((item) => item.objectId === objectId);
    if (group) return `cassis_groups: ${group.name}`;
    const role = this.relationRoles().find((item) => item.objectId === objectId);
    if (role) return `cassis_roles: ${role.objectName}`;
    const user = this.relationUsers().find((item) => item.id === objectId);
    if (user) return `cassis_users: ${user.fullName ? `${user.fullName} (${user.username})` : user.username}`;
    const item = this.cases().find((entry) => entry.objectId === objectId);
    if (item) {
      const name = [item.diaryNumber, item.caseSentence].filter(Boolean).join(' — ');
      return `base_case: ${name || '(utan diarienummer och rubrik)'}`;
    }
    const record = this.records().find((entry) => entry.objectId === objectId);
    return record ? `base_record: ${record.name || '(utan namn)'}` : 'Okänt objekt (kan ha tagits bort)';
  }

  protected async search(): Promise<void> {
    await this.run(async () => {
      const query = this.searchQuery.trim();
      const results = await this.request<SearchResult[]>(`/search?q=${encodeURIComponent(query)}`);
      await this.refresh();
      this.lastSearchQuery = query;
      this.results.set(results);
      this.searched.set(true);
    });
  }
}
