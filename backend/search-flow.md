# Sökflöde

Det här dokumentet beskriver fritextsökningen från formuläret till databasen och hur en sökträff öppnas.

## Anropsordning

```mermaid
sequenceDiagram
    actor User as Användare
    participant View as app.html
    participant App as App.search()
    participant Request as App.request()
    participant API as GET /api/search
    participant DB as MySQL

    User->>View: Skickar formuläret
    View->>App: ngSubmit="search()"
    App->>App: run() sätter busy=true
    App->>App: Trimmar söktexten
    App->>Request: GET /search?q=encodeURIComponent(query)
    Request->>API: Authorization: Bearer <token>
    API->>API: Middleware autentiserar session och kräver read
    API->>API: Validerar q (1-255 tecken, inte bara blanksteg)
    API->>DB: Kör parameteriserad sökfråga
    DB-->>API: Sökträffar sorterade på created och objectId
    API-->>Request: JSON-array
    Request-->>App: SearchResult[]
    App->>Request: refresh() uppdaterar ärenden, handlingar och dokument
    App->>App: Sparar results och sätter searched=true
    App->>View: Angular renderar den sorterade resultatlistan
    App->>App: run() sätter busy=false
```

## SQL-sökning

Routen finns i [server.js](src/server.js). Den begränsar resultaten till `base_case`, `base_record` och `base_document`, och vänsterkopplar deras tabeller till `cassis_objects`.

Söktexten matchas mot en sammanfogning av objektmetadata och relevanta ärende-, handlings- och dokumentfält. Dokumentets `originalFilename` söks separat. `case_extraclass` hanteras med en `EXISTS`-del eftersom ett ärende kan ha flera extraklassvärden. Dokumentens filinnehåll genomsöks inte.

SQL-parametrarna skickas i samma ordning som platshållarna förekommer:

1. `PARENT_RELATION_TYPE` används i kopplingen till relationen som identifierar handlingens ärende.
2. `query.trim()` används för textsökningen i de sammanfogade fälten.
3. Samma söktext används för `originalFilename`.
4. Samma söktext används för `case_extraclass.value`.

Varje `?` är en separat parameter. Parametrarna gör att söktexten behandlas som data, inte som SQL-kod.

Svaret innehåller bland annat `objectId`, `objectType`, `created`, `createdBy`, `diaryNumber`, `caseSentence`, `name`, `recordType` och dokumentmetadata. `label` är ett gemensamt hjälpfält som beräknas med `COALESCE(c.diaryNumber, r.name, d.name)`: första icke-`NULL`-värdet väljs.

## Öppna en träff

När användaren aktiverar en rad anropar `app.html` `selectResult(result)` i [app.ts](../frontend/src/app/app.ts):

- `base_case`: väljer ärendet med samma ID.
- `base_record`: väljer handlingen och öppnar dess ärende.
- `base_document`: hittar dokumentets handling och öppnar den handlingens ärende.
- Om objektet eller dess överordnade ärende inte längre finns visas ett felmeddelande.

Sökningen visar 400 vid ogiltig eller tom söktext, 401 vid saknad eller utgången session och 403 om användaren saknar läsbehörighet. `run()` visar felmeddelandet och återställer `busy`.