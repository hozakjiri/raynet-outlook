# Raynet pro Outlook

Doplněk pro Outlook (nový Outlook, Outlook na webu i klasický Outlook pro Windows/Mac), kterým se RAYNET CRM ovládá přímo z pošty a kalendáře. Tlačítko **Raynet** se objeví při čtení e-mailu, při psaní e-mailu a v otevřené schůzce v kalendáři.

## Aktuální nasazení (Technotrade)

- **Doplněk:** https://hozakjiri.github.io/raynet-outlook/ (GitHub Pages ze složky `docs/`, bez serveru)
- **Kód:** GitHub `hozakjiri/raynet-outlook` (veřejný – neobsahuje žádné klíče ani tokeny), větev `main`. Každý push na `main` se do pár minut zveřejní.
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
- **E-maily bez nepořádku:** Raynet z e-mailu uloženého přes API („Nepodporovaný e-mail“) odstraní veškeré formátování i řádky. Doplněk proto nejdřív hledá stejný e-mail, který Raynet už má ze **synchronizace pošty** (zdroj „Inbox & Outbox“, stav Realizován, stejný předmět, ±3 dny), a jen ho **připojí ke klientovi a OP** – s původním formátováním a přílohami, bez kopie a bez nahrávání příloh znovu. Kopii založí jen tehdy, když e-mail v Raynetu ještě není (a pak jen poslední zprávu z vlákna).
- **Číslo OP v e-mailu** (např. `OP-26-148` v předmětu nebo textu): doplněk OP najde, předvybere jeho firmu a OP a u čteného e-mailu otevře záložku **K OP**. Při psaní nabídne **vložit číslo OP do předmětu**, takže se odpovědi zákazníka samy spárují. Při odeslání (zvoleném i automatickém) jde e-mail s číslem OP k tomuto OP, i když adresát v Raynetu není.

### Akce

| Kde | Záložka | Co udělá |
|---|---|---|
| Čtení e-mailu | **Nový OP** | Založí obchodní případ (předmět, **typ obchodu** – Projekt / Prodej / Servis / Série, stav podle typu, hodnota, termín, popis z e-mailu), přiloží .eml a založí e-mailovou aktivitu. Naposledy použitý typ se příště předvybere |
| | **K OP** | Přidá e-mail k existujícímu OP (příloha .eml, e-mailová aktivita), volitelně **změní stav OP** (nabízí jen stavy typu daného OP) |
| | **Úkol** | Jako v Raynetu: Předmět, **Zadavatel ⇄ Řešitel** (kolegové z Raynetu, tlačítko pro prohození), **Naplánováno** (kdy na úkolu pracovat, rychlé volby Dnes / Zítra / Za 3 dny / Za týden / Nenaplánovat), **Deadline** (do kdy musí být hotovo), Priorita, **Kategorie**, Obchodní případ, Zadání (volitelně celý formátovaný e-mail + přílohy), **Štítky**, **Soukromý úkol**, **Hotovo** s Řešením |
| | **Schůzka** | Schůzka nebo telefonát v Raynetu; schůzku zároveň **otevře v kalendáři Outlooku** s pozvánkou kontaktu |
| Psaní e-mailu | **Zalogovat** | Uloží psaný e-mail jako e-mailovou aktivitu k firmě, osobě a OP |
| | Úkol, Schůzka | jako výše |
| Schůzka v kalendáři | **Do Raynetu** | Uloží schůzku z Outlooku (čas, místo, účastníci, popis) do Raynetu s vazbou na firmu a OP. **Vazbu si pamatuje**, takže další uložení schůzku v Raynetu aktualizuje a nevytvoří duplicitu |
| | Úkol | jako výše |
| Psaní e-mailu | **Zalogovat při odeslání** | Zaškrtnutím se e-mail uloží do Raynetu až při odeslání (s konečným textem) k vybrané firmě/osobě/OP. Volitelně **připomínka „Ozvat se“** za 2 / 3 / 7 / 14 dní (úkol v 9:00) |
| Odeslání (bez panelu) | automaticky | Volba v Nastavení: každý odeslaný e-mail známému zákazníkovi se uloží jako aktivita. Neznámým adresátům se nic nezakládá, interní e-maily se neukládají, odeslání se nikdy neblokuje |
| Mobil (Outlook iOS/Android) | čtení e-mailu | Karta klienta, Nový OP, K OP, Úkol, Schůzka do Raynetu, Kalendář (bez exportu .eml a vytváření schůzky v kalendáři Outlooku) |
| Všude | **Kalendář** | Nahoře **úkoly po termínu** (✓ Hotovo / Zítra / + týden). Pod tím moje schůzky, úkoly a telefonáty z Raynetu na 7, 14 nebo 30 dní; úkoly jde rovnou dokončit nebo posunout, schůzky a telefonáty mají tlačítko **📅 Do Outlooku** |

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
Outlook  ──►  panel doplňku (docs/src: taskpane.html, app.js, core.js, rn-api.js)
                 │  token uživatele (z poštovní schránky)
                 ├──►  RAYNET CRM REST API v2 (app.raynet.cz/api/v2) – volá se přímo z Outlooku
                 └──►  ARES (ares.gov.cz) – údaje firmy podle IČO / názvu
Odeslání e-mailu ──►  docs/src/launchevent.js (OnMessageSend) ──► Raynet
```

Žádný vlastní server: Raynet i ARES povolují volání z prohlížeče (CORS), takže doplněk je jen sada statických souborů. Token jde z Outlooku rovnou do Raynetu, nikudy jinudy.

### Logické operace → Raynet API

| Operace (lib/handlers.js) | Raynet volání |
|---|---|
| `GET /api/config` | `userAccount` (vlastník), `businessCasePhase` (stavy s typem), `businessCaseType`, `activityCategory` |
| `GET /api/lookup?email=` | `person?contactInfo.email`, `company?primaryAddress-contactInfo.email/www` |
| `GET /api/companies?q=` | `company?name[LIKE_NOCASE]` |
| `GET /api/ares?ico=` | ARES + `company?regNumber` |
| `GET /api/client?companyId=` | `businessCase?company&status=B_ACTIVE`, `activity?companyContextFilter` |
| `GET /api/agenda?from=&till=` | `activity?owner-id&scheduledFrom[GE/LE]` |
| `POST /api/businesscase` | (`company`, `person`) → `PUT businessCase`, `fileUpload` + `attachment`, `PUT email` |
| `POST /api/attach` | `fileUpload` + `attachment`, `PUT email`, `POST businessCase/{id}` (fáze) |
| `POST /api/task` | `PUT task` (`owner` = zadavatel, `resolver` = řešitel, `category`, `scheduledFrom/Till`, `tags`), `POST task/{id}` (soukromý / hotovo), `fileUpload` + `attachment/task` |
| `GET /api/bcbycode?code=` | `businessCase?code=` |
| `GET /api/users` | `userAccount` (seznam kolegů) |
| `GET /api/overdue?today=` | `task?owner-id&deadline[LT]`, `task?personFilter&deadline[LT]` |
| `POST /api/taskupdate` | `POST task/{id}` (`status: COMPLETED` / nový `deadline`) |
| `POST /api/meeting` | `PUT meeting` / `PUT phonecall`, aktualizace `POST meeting/{id}` |
| `POST /api/emaillog` | `email?title&status=COMPLETED&completed[GE/LE]` → `POST email/{id}` (připojit synchronizovaný), jinak `PUT email` |
| `POST /api/sendlog` | (odeslání e-mailu) číslo OP → `businessCase?code`, jinak `person`/`company` lookup → `PUT email`; připomínka → `PUT task` |

## Nasazení (GitHub Pages)

1. Zdrojová logika je v `lib/`, sestavuje se do `docs/src/rn-api.js` a `docs/src/launchevent.js`:
   ```bash
   npm install
   npm run build      # po každé změně v lib/ (výsledné soubory se commitují)
   ```
2. GitHub → repozitář → **Settings → Pages** → Source: **Deploy from a branch**, větev `main`, složka **/docs**.
3. **Manifest:** `node scripts/build-manifest.mjs hozakjiri.github.io/raynet-outlook` (ID doplňku z `.addin-id` se nesmí měnit).
4. **Firma:** admin.microsoft.com → Integrované aplikace → Raynet pro Outlook → aktualizovat manifest. Pro vyzkoušení jen pro sebe: `aka.ms/olksideload` → Vlastní doplňky → Přidat ze souboru.

Změny v kódu (bez změny manifestu) se k uživatelům dostanou samy do ~10 minut (cache GitHub Pages). Nový manifest je potřeba jen při změně tlačítek, událostí nebo adresy.

## Ověření proti ostrému Raynetu (bez nasazení)

```powershell
npm install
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

- Token je uložený v poštovní schránce uživatele (roamingSettings doplňku) a posílá se přes HTTPS přímo do Raynetu – žádný mezičlánek.
- Repozitář je veřejný, ale neobsahuje žádné klíče, tokeny ani firemní data.
- Token, který odejde se zaměstnancem nebo unikne, zrušte v Raynetu (Pro vývojáře → API klíče).
- Oprávnění doplňku `ReadWriteItem` je potřeba kvůli čtení psaného e-mailu a uložení vazby schůzky na Raynet (custom properties položky).

## Struktura

```
manifest.template.xml          manifest (čtení/psaní e-mailu, schůzky, odeslání, mobil)
scripts/build-manifest.mjs     generátor manifest.xml
scripts/smoke-test.mjs         živé ověření proti Raynetu
lib/handlers.js                logika (kontrola duplicit, zakládání, aktivity, logování při odeslání)
lib/raynet.js                  klient Raynet API (token i basic auth)
lib/ares.js                    ARES podle IČO / názvu
lib/token.js, bytes.js         čtení Raynet tokenu, base64
lib/local-api.js               vstup pro panel → docs/src/rn-api.js
lib/launchevent.src.js         odesílací událost → docs/src/launchevent.js
lib/runtime-polyfills.js       náhrady pro odlehčené JS prostředí klasického Outlooku
docs/src/taskpane.html|css     panel (barvy Technotrade)
docs/src/core.js, app.js       Outlook API, nastavení, karta klienta, záložky, kalendář
docs/src/commands.html         běhové prostředí pro tlačítka a odesílací událost
docs/assets/                   ikony (desktop i mobil)
```
