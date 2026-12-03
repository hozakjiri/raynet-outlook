# Raynet pro Outlook

Doplněk pro Outlook (nový Outlook, Outlook na webu i klasický Outlook pro Windows/Mac), kterým se RAYNET CRM ovládá přímo z pošty a kalendáře. Tlačítko **Raynet** se objeví při čtení e-mailu, při psaní e-mailu a v otevřené schůzce v kalendáři.

## Aktuální nasazení (Technotrade)

- **Web + API:** https://raynet-outlook.netlify.app (Netlify, tým „hozakjiri's team“, bezplatný tarif, viditelnost Public)
- **Kód:** GitHub `hozakjiri/raynet-outlook` (soukromý), větev `main`. Každý push se automaticky nasadí na Netlify.
- **ID doplňku:** v souboru `.addin-id` – při dalších verzích manifestu ho neměnit.
- **Přihlášení uživatelů:** Bearer token z Raynetu. Název instance je volitelný a slouží jen pro odkazy do Raynetu (při přihlášení tokenem se do Raynetu neposílá).

## Co umí

### Karta klienta (nahoře v panelu, ve všech režimech)
- Výběr kontaktu z e-mailu nebo schůzky: odesílatel, příjemci, účastníci. Vlastní doména se přeskakuje.
- **Firma a osoba z Raynetu.** Když v Raynetu existují, použijí se. Když neexistují, doplněk je založí: firmu i s načtením z **ARES** podle IČO, osobu s vazbou na firmu. Duplicity se kontrolují podle IČO, názvu, domény a e-mailu.
- **Otevřené obchodní případy** firmy (fáze, hodnota), **nadcházející** a **poslední aktivity**, odkazy do Raynetu.

### Další chování
- **Připnutý panel** (📌) se při výběru jiného e-mailu sám načte znovu.
- **Varování před duplicitním OP**: když má firma otevřený OP s podobným názvem, doplněk nabídne přidat e-mail k němu.
- Dotazy do Raynetu při dohledání kontaktu běží souběžně.

### Akce

| Kde | Záložka | Co udělá |
|---|---|---|
| Čtení e-mailu | **Nový OP** | Založí obchodní případ (předmět, fáze, hodnota, termín, popis z e-mailu), přiloží .eml a založí e-mailovou aktivitu |
| | **K OP** | Přidá e-mail k existujícímu OP (příloha .eml, e-mailová aktivita), volitelně **posune fázi OP** |
| | **Úkol** | Úkol s termínem (rychlé volby Dnes / Zítra / Za 3 dny / Za týden), prioritou a vazbou na firmu a OP |
| | **Schůzka** | Schůzka nebo telefonát v Raynetu; schůzku zároveň **otevře v kalendáři Outlooku** s pozvánkou kontaktu |
| Psaní e-mailu | **Zalogovat** | Uloží psaný e-mail jako e-mailovou aktivitu k firmě, osobě a OP |
| | Úkol, Schůzka | jako výše |
| Schůzka v kalendáři | **Do Raynetu** | Uloží schůzku z Outlooku (čas, místo, účastníci, popis) do Raynetu s vazbou na firmu a OP. **Vazbu si pamatuje**, takže další uložení schůzku v Raynetu aktualizuje a nevytvoří duplicitu |
| | Úkol | jako výše |
| Psaní e-mailu | **Zalogovat při odeslání** | Zaškrtnutím se e-mail uloží do Raynetu až při odeslání (s konečným textem) k vybrané firmě/osobě/OP |
| Odeslání (bez panelu) | automaticky | Volba v Nastavení: každý odeslaný e-mail známému zákazníkovi se uloží jako aktivita. Neznámým adresátům se nic nezakládá, interní e-maily se neukládají, odeslání se nikdy neblokuje |
| Mobil (Outlook iOS/Android) | čtení e-mailu | Karta klienta, Nový OP, K OP, Úkol, Schůzka do Raynetu, Kalendář (bez exportu .eml a vytváření schůzky v kalendáři Outlooku) |
| Všude | **Kalendář** | Moje schůzky, úkoly a telefonáty z Raynetu na 7, 14 nebo 30 dní. U každé položky tlačítko **📅 Do Outlooku**, které vytvoří předvyplněnou schůzku v kalendáři Outlooku |

> Trvalé jednosměrné zobrazení celého Raynet kalendáře v Outlooku umí Raynet sám přes odběr internetového kalendáře (Raynet → Kalendář → Synchronizace s MS Outlook). Doplněk to doplňuje o opačný směr a o vazby na firmy a OP.

## Přihlášení – každý uživatel zvlášť

Při prvním otevření panelu se ukáže **Nastavení (⚙)**:

- **Raynet API token** (Bearer): v Raynetu vaše jméno → Nastavení → Pro vývojáře → API klíče. Token v sobě obsahuje instanci, login i klíč, takže víc vyplňovat není potřeba.
- **Název instance**: jen kvůli odkazům „Otevřít v Raynetu“, např. `technotrade`.
- Alternativa bez tokenu: přihlašovací e-mail + API klíč + název instance.
- Výchozí rating, stav a vztah pro nově zakládané firmy.

Údaje se po uložení ověří proti Raynetu a uloží se do poštovní schránky uživatele (Office *roamingSettings*). Fungují pak na všech jeho zařízeních, jiní uživatelé je nevidí a server je neukládá. Vlastníkem všech záznamů je přihlášený uživatel.

## Architektura

```
Outlook  ──►  panel doplňku (web/src: core.js + app.js, statické HTML/JS)
                 │  token uživatele v hlavičce X-Raynet-Token
                 ▼
           /api  (Netlify Function, netlify/functions/api.mjs) – bezstavová proxy, nic neukládá ani neloguje
                 ├──►  RAYNET CRM REST API v2 (app.raynet.cz/api/v2)
                 └──►  ARES (ares.gov.cz) – údaje firmy podle IČO
```

Proxy je potřeba, protože prohlížeč v Outlooku nesmí volat Raynet API napřímo (CORS). Volá jen pevně dané adresy.

### Endpointy proxy → Raynet API

| Endpoint | Raynet volání |
|---|---|
| `GET /api/config` | `userAccount` (vlastník), `businessCasePhase` |
| `GET /api/lookup?email=` | `person?contactInfo.email`, `company?primaryAddress-contactInfo.email/www` |
| `GET /api/companies?q=` | `company?name[LIKE_NOCASE]` |
| `GET /api/ares?ico=` | ARES + `company?regNumber` |
| `GET /api/client?companyId=` | `businessCase?company&status=B_ACTIVE`, `activity?companyContextFilter` |
| `GET /api/agenda?from=&till=` | `activity?owner-id&scheduledFrom[GE/LE]` |
| `POST /api/businesscase` | (`company`, `person`) → `PUT businessCase`, `fileUpload` + `attachment`, `PUT email` |
| `POST /api/attach` | `fileUpload` + `attachment`, `PUT email`, `POST businessCase/{id}` (fáze) |
| `POST /api/task` | `PUT task` |
| `POST /api/meeting` | `PUT meeting` / `PUT phonecall`, aktualizace `POST meeting/{id}` |
| `POST /api/emaillog` | `PUT email` |
| `POST /api/sendlog` | (odeslání e-mailu) `person`/`company` lookup → `PUT email` |

## Nasazení (Netlify, bezplatný tarif)

Hosting je na Netlify: statický panel ze složky `web/` a serverová proxy jako Netlify Function `/api/*`. Bezplatný tarif umožňuje i komerční použití. Žádné serverové tajemství se nenastavuje.

1. **Kód na GitHubu:** soukromý repozitář s obsahem tohoto projektu.
2. **Netlify:** app.netlify.com → přihlášení přes GitHub → **Add new site → Import an existing project → GitHub** → vybrat repozitář. Nastavení se načte z `netlify.toml` (publish `web`, functions `netlify/functions`) → **Deploy**. Výsledná adresa je např. `technotrade-raynet.netlify.app`. Každý další push na GitHub se nasadí automaticky.
3. **Kontrola:** `https://<adresa>/src/taskpane.html` mimo Outlook zobrazí „Doplněk běží pouze v Outlooku.“
4. **Manifest:** `node scripts/build-manifest.mjs <adresa>` vytvoří `manifest.xml` (+ `.addin-id`; ten si ponechte pro další verze, ID doplňku se nesmí měnit).
5. **Vyzkoušení jen pro sebe:** Outlook na webu → `aka.ms/olksideload` → Moje doplňky → Vlastní doplňky → Přidat ze souboru → `manifest.xml`.
6. **Celá firma:** admin.microsoft.com → Nastavení → **Integrované aplikace → Nahrát vlastní aplikace → Doplněk pro Office** → `manifest.xml` → uživatelé/skupina → Nasadit (do 24 h).

Limity bezplatného Netlify: požadavek max. 6 MB, proto se k OP přikládají e-maily do 4 MB (větší přílohy uložte do Raynetu ručně). Funkce má časový limit 10 s, což na běžné akce stačí.

## Ověření proti ostrému Raynetu (bez nasazení)

```powershell
$env:RAYNET_TOKEN="v2…"; $env:RAYNET_INSTANCE="technotrade"
node scripts/smoke-test.mjs --email nekdo@zakaznik.cz          # jen čte
node scripts/smoke-test.mjs --write                              # + založí testovací úkol na zítra
```

Skript ověří přihlášení tokenem, fáze OP, váš kalendář na 14 dní, dohledání osoby, firmy a OP podle e-mailu a volitelně zápis. Na co se při prvním běhu dívat:

- **Bearer token bez X-Instance-Name**: když přihlášení selže, zkuste nastavit `RAYNET_INSTANCE`.
- **Filtr aktivit** (`/activity/`, `companyContextFilter`, `owner-id`) a typ aktivity v odpovědi (`entityName`): podle toho se zobrazují ikonky v Kalendáři.
- **Odkazy** `https://app.raynet.cz/{instance}/?view=DetailView&en=…&ei=…`: když nesedí, upraví se ve funkci `url()` v `lib/raynet.js`.
- **Místo schůzky** (`meetingPlace`) se zapisuje aktualizací po založení. Pro jistotu je místo i v popisu.

## Raynet MCP (AI asistent)

MCP token z Raynetu není pro tento doplněk. Slouží k připojení Raynetu do AI asistenta (Claude, ChatGPT, Copilot), který pak Raynet ovládá v přirozené řeči („naplánuj mi schůzku s ACME na čtvrtek“). Doplněk používá REST API, protože potřebuje přesná, opakovatelná volání bez AI.

## Bezpečnost

- Token je uložený v poštovní schránce uživatele (roamingSettings doplňku) a do Raynetu se posílá jen přes HTTPS proxy, která ho neukládá ani neloguje.
- Token, který odejde se zaměstnancem nebo unikne, zrušte v Raynetu (Pro vývojáře → API klíče).
- Oprávnění doplňku `ReadWriteItem` je potřeba kvůli čtení psaného e-mailu a uložení vazby schůzky na Raynet (custom properties položky).

## Struktura

```
manifest.template.xml          manifest (čtení/psaní e-mailu, organizátor/účastník schůzky)
netlify.toml                   konfigurace hostingu
scripts/build-manifest.mjs     generátor manifest.xml
scripts/smoke-test.mjs         živé ověření proti Raynetu
web/src/taskpane.html|css      panel (barvy Technotrade)
web/src/core.js                Outlook API, nastavení, volání proxy, pomocníci
web/src/app.js                 karta klienta, záložky, akce, kalendář
web/src/launchevent.js         zalogování při odeslání (OnMessageSend, bez panelu)
web/src/commands.html          běhové prostředí pro tlačítka a odesílací událost
web/assets/                    ikony
netlify/functions/api.mjs      vstupní bod /api/* (Netlify Function)
lib/handlers.js                endpointy (kontrola duplicit, zakládání, aktivity)
lib/raynet.js                  klient Raynet API (token i basic auth)
lib/token.js                   čtení Raynet tokenu (login uživatele)
lib/ares.js                    ARES podle IČO
```
