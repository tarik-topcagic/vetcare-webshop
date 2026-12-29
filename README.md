# VetCare

- `VetCare.Api` — ASP.NET Core 8 Web API, serves the built Angular app from `wwwroot` plus
  product photos from `VetCare.Api/product-images`.
- `vetcare-frontend` — Angular app. `ng build` outputs straight into `VetCare.Api/wwwroot`.
- `VetCare.Import` — one-time/idempotent console tool that imports the cleaned OLX product
  export into the database. Not part of the running app; run it manually when needed.

## Prerequisites

- .NET 8 SDK (see `global.json`)
- Node.js + Angular CLI (for `vetcare-frontend`)
- PostgreSQL 16+ running locally (or reachable) for `VetCare.Api`'s database

## Database setup (fresh machine)

1. **Create a dedicated database role and database.** Don't use the `postgres` superuser for
   the app. Connect as an existing superuser (e.g. via the "SQL Shell (psql)" the PostgreSQL
   installer adds to the Start menu) and run:

   ```sql
   CREATE ROLE vetcare_app WITH LOGIN PASSWORD 'choose-a-strong-password-here';
   CREATE DATABASE vetcare OWNER vetcare_app;
   ```

2. **Store the connection string in user secrets** (never in `appsettings*.json` — those are
   committed to git):

   ```sh
   cd VetCare.Api
   dotnet user-secrets init   # only needed once; already done in this repo
   dotnet user-secrets set "ConnectionStrings:DefaultConnection" \
     "Host=localhost;Port=5432;Database=vetcare;Username=vetcare_app;Password=choose-a-strong-password-here"
   ```

   In production, set the `ConnectionStrings__DefaultConnection` environment variable instead
   (double underscore — that's how .NET configuration maps env vars to the nested
   `ConnectionStrings:DefaultConnection` key).

3. **Apply migrations** to create the schema:

   ```sh
   cd VetCare.Api
   dotnet ef database update
   ```

   This creates all tables (Products, ProductImages, Categories, ProductCategories, Orders,
   OrderItems, ContactMessages). The 10 product categories are seeded automatically the first time the API
   starts (only if the Categories table is empty — see `Data/DbSeeder.cs`), not by the
   migration itself.

4. **(Optional, once) import the OLX product catalog.** Requires `raw_podaci/` to be present
   locally (it's gitignored, not part of the repo) with `olx_products_clean.csv` and
   `olx_images/`:

   ```sh
   cd VetCare.Import
   dotnet run
   ```

   Safe to re-run — it matches existing products by their OLX ad id and skips ones already
   imported, so running it twice does not create duplicates.

## E-mail notifications (contact form)

Messages from the `/kontakt` page are always saved to the `ContactMessages` table first. The API
then tries to send a notification e-mail over SMTP. If e-mail is not configured, or sending
fails, the message stays saved and the error is recorded in `ContactMessages.EmailError`.

Configuration section `Email`:

| Key | Meaning | Default |
| --- | --- | --- |
| `Email:Host` | SMTP server | `smtp.gmail.com` |
| `Email:Port` | SMTP port (587 = STARTTLS, 465 = implicit TLS) | `587` |
| `Email:Username` | SMTP login (the Gmail address) | empty |
| `Email:From` | Sender address; falls back to `Email:Username` when empty | empty |
| `Email:To` | Address that receives the notifications | empty |
| `Email:AppPassword` | Gmail app password. **Secret: never put it in any file** | — |
| `Email:TimeoutSeconds` | Time limit for one e-mail (connect, TLS, login and send together), 5–120 | `30` |
| `Email:RequestWaitSeconds` | How long a customer request waits for the e-mails before they continue in the background, 0–30 | `5` |
| `Email:CheckCertificateRevocation` | Check whether the SMTP server's TLS certificate was revoked | `true` |

If `Email:Username`, `Email:To` or `Email:AppPassword` is empty, sending is skipped and the
message is saved with the error "Email nije konfigurisan.".

Development (user secrets, stored outside the repository):

```sh
cd VetCare.Api
dotnet user-secrets set "Email:Username" "<gmail address>"
dotnet user-secrets set "Email:From" "<sender address>"
dotnet user-secrets set "Email:To" "<recipient address>"
dotnet user-secrets set "Email:AppPassword" "<app password>"
```

Production: set the environment variables `Email__Host`, `Email__Port`, `Email__Username`,
`Email__From`, `Email__To` and `Email__AppPassword` (double underscore). The optional
`Email__TimeoutSeconds`, `Email__RequestWaitSeconds` and `Email__CheckCertificateRevocation` work
the same way.

E-mails are sent by a background queue in the API (3 workers, at most 100 waiting e-mails). The
contact form and the checkout wait at most `Email:RequestWaitSeconds` for the e-mails; slower e-mails
keep going in the background and the result (sent time or error) is written to the database when
it is known. Every attempt is logged with timings per phase (connect, greeting and TLS, login,
send), without addresses, passwords or message text. When the API shuts down, an e-mail that is
still being sent gets up to 10 seconds to finish; e-mails that have not started are recorded with
the error "Slanje prekinuto zbog gašenja servera." and can be resent from the admin.

## Orders (cart and checkout)

Orders from the `/narudzba` page are posted to `POST /api/orders` and saved to the `Orders` and
`OrderItems` tables first. Prices are always recomputed on the server (the sale price when a sale
is active). After saving, two plain-text e-mails are sent at the same time with the same `Email`
settings as above:

- a notification to `Email:To` with the subject "Nova narudžba VC-0001";
- a confirmation to the customer with the subject "Vaša narudžba VC-0001" (Reply-To is `Email:To`).

If e-mail is not configured or sending fails, the order stays saved and the error is recorded in
`Orders.OwnerEmailError` / `Orders.CustomerEmailError`.

Order numbers (`VC-0001`, `VC-0002`, …) come from the PostgreSQL sequence `OrderNumberSequence`.
To start again from `VC-0001` on an empty database, run
`ALTER SEQUENCE "OrderNumberSequence" RESTART WITH 1;` after deleting all orders.

Configuration section `Shop`:

| Key | Meaning | Default |
| --- | --- | --- |
| `Shop:Phone` | Pharmacy phone number shown in the customer confirmation e-mail | `+387 61 693 222` |

Production: `Shop__Phone` (double underscore).

Limits: 5 orders per IP per 15 minutes, 20 per IP per day and 5 per e-mail address per day
(HTTP 429 after that).

In the admin panel, `/admin/narudzbe` lists the orders with search and status filters, and the
detail page lets the owner change the status (Nova, Potvrđena, Realizovana, Otkazana), delete an
order and send again the e-mails that failed or were never sent. E-mails that were already sent are
never sent twice, and the resend action is limited to 3 times per order per hour (kept in memory,
so it resets when the API restarts). The number of orders in status Nova is part of
`GET /api/admin/notifications/summary` and drives the sidebar badge and the dashboard card.

## Running the app

```sh
cd VetCare.Api
dotnet run
```

For frontend development with live reload, run `ng serve` in `vetcare-frontend` instead (it
proxies `/api` to the API per `proxy.conf.json`) rather than rebuilding into `wwwroot` on every
change.

## Adding a new migration later

```sh
cd VetCare.Api
dotnet ef migrations add <DescriptiveName>
dotnet ef database update
```
