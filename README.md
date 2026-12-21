# The Million Pixel Project

A 1000 × 1000 photo wall. Every pixel is a photo.

- **Zoomed out**, each pixel shows the average colour of its photo, so the wall reads as a mosaic.
- **Zoomed in**, the colours open up into the photos themselves. Zoom in on a photo and its note
  appears beside it by itself, with likes, a share link and a report button.
- **Photo wall mode** is the default view: an endless tour of random photos (bigger photos appear
  more often, in proportion to their pixels). It zooms in on a photo, shows it, zooms out, moves to
  the next one and zooms in again. While zooming in the photo de-pixelates smoothly, from the
  wall's average colours to the sharp picture, becoming clear when the whole photo fills the same
  share of the screen whatever its size. Between photos it only zooms out part of the way; a
  minimap in the corner shows the whole wall with the current photo flashing on it. Dragging or zooming the wall leaves the mode; it comes
  back after 20 seconds without interaction, or with the **Resume photo wall** button.
- **Text instead of a photo:** buyers can type a short text (up to 140 characters) for a pixel, a
  block or a shop and style it: seven font styles (system fonts, since the CSP only allows fonts from the
  site itself), bold, italic, alignment, text and background colours, and size. The text auto-fits
  the shape of the pixels and is drawn into an image in the browser, so the server, the wall and
  photo wall mode treat it exactly like a photo.
- **Framing:** buyers drag and zoom their photo inside a frame with the exact shape of their
  pixels (square for a single pixel, w:h for a block or the box round a shop), from "fill" down to
  the whole photo. Only the framed area is uploaded, and on the wall a shop's photo shows only
  inside its walls.
- **Addresses:** under the photos lies a map of an imaginary Tunisian medina, *Medina en-Nour*
  (مدينة النور, "the city of light"), and every pixel has its own address in it, such as
  *13 Sabbat ech-Chebbek, Qahwet el-Bahr, table 177, Houmet es-Sebbala*. The medina has quarters
  (*houma*), each with its mosque; winding lanes (*nahj*, *zenqa*, *sabbat*); souks named after
  trades, lined with shops, cafés, restaurants, bakeries, spice shops and bookshops; schools,
  bathhouses, little gardens and playgrounds; squares (*rahba*); landmarks (the Great Mosque, the
  Kasbah, a palace, the grand covered market, a garden, an olive grove and a palm grove); in the
  middle, *Jnen el-Khadra* ("the green garden"), a garden in an outline its visitors will know at
  a glance without being told, set into the medina with the river for its sea and an alley for
  the rest of its edge, which the souks round it run into, with paths in from it on every side;
  where souks and a bridge come together before its busiest gate, its car park (*Mawqef
  el-Khadra*), bays either side of a drive to the gate and trees along its sides. The blocks round
  it follow its outline, in rows with alleys running straight out from it. A wide promenade runs
  down its coast from the north cape to an open-air concert hall for about 2,500 people
  (66 × 44 m) in the middle of its south, and narrower paths go inland by the hills, across the
  steppe, through the water garden and on past a big plaza (*Sahet en-Najma*, 48 × 32 m, an
  eight-pointed star round a fountain in its paving and palms round it) to the south gate. Its
  cafés stand beside them, and ferry piers reach out into its sea, each with its icon and its address. On its north cape,
  among lawns under trees, one low, round building, flat as a pancake, covers the cape out to the
  water, glazed all along it: offices for three firms side by side, each about 200 m² or more and
  each out to the river, opening into one another through doorways and onto a lounge they share
  (*Le Salon*, a courtyard with a tree and a ring of benches, the building's way in). West to
  east: an IT service provider, *Aziz IT* (server racks under a satellite dish), an architects'
  studio, *Agence d'architecture Rõübà Hànnáchî* (a long model table), and, the largest, on the
  cape's corner, a research institute, *Alan Zhao Institute* (round a planted light well). A full-size football ground (105 × 68 m) is a block
  of the medina, with its street and plots round it. Everything is drawn to one scale, about a
  metre a pixel, and the tests hold it to real sizes: souks 5 m wide all along, lined with shops about 5 × 8 m,
  courtyard houses of a few hundred square metres sharing party walls (a house with no street at
  its door reached by a dead-end passage through its block), 7 m gates, the Great Mosque 100 m
  long. Car parks are rows of shops on a souk given over to parking (2.5 × 5 m bays, cars nosing
  in off the souk, trees behind), so cars come in off the main roads near the gates and the
  busiest places, and the medina itself is for walking. Where three souks meet, the junction widens into a
  little round square with a public fountain (*sabil*), each with its own name; a helipad stands by
  the east wall. Just north of the Great Mosque, as the old ones grew up beside the mosque, is the
  university, Jamiet ez-Zitouna: a 120 × 86 m campus of faculty ranges round a planted quad with a
  fountain, laid out symmetrically: entered by a gate on its south side, with the domed library
  facing it across the quad and a lecture theatre either side. A souk that would run alongside the river or the garden gives way to the quay or
  the garden's alley (its quarters becoming one), so every souk ends at another street, a
  bridge, the quay or a gate, never in a dead end; two that would only meet out in the water
  are joined on the land by a curve instead, and where souks reach the green garden it has
  gates, each a square on its alley with a path straight in. A lane that would run along the
  quay with only a sliver of houses between them runs into it instead, the quay widening there.
- **The medina lives through the visitor's day and year** (`public/js/calendar.js`): the green
  garden's plantings follow the season (orange blossom in spring, ripe wheat in summer, dates and
  olives in autumn, oranges in winter); on Sundays the weekly market's souk fills with stalls;
  after dark lanterns light the souks, quays, fountains and gates, claimed pixels glow like lit
  windows, and in Ramadan coloured lights are strung across the souks. Add `?date=2027-02-14` to
  the address to see another day. Two ferry lines (double-ended river ferries,
  14 m long) sail mid-channel between the garden's piers, berthing alongside each, and feluccas
  (9 m) sail the river in lanes of their own, turning before the wall; boats pass under the
  bridges and never bump into each other (the tests sail them, hull and all, through two of their
  longest rounds, a quarter of a second at a time, to check). Click a free house for its own Tunisian front door (`door()` in `pictures.js`), which
  also shows beside every address; from any card, *Walk from here* and a second click draw the way
  on foot along the lanes, with the walking time. In photo wall mode, the footsteps button takes a
  guided walk (*jawla*) from gate to gate, showing the photos along the way. Click an icon on
  the map (a landmark, café, mosque, pitch…) for a drawn picture of the place
  (`public/js/pictures.js`), in the colours of the time of day. Inside, where its main towns are,
  stand statues of people born there, each labelled with their name and what they were (Ibn
  Khaldun, Habib Bourguiba, Aboul-Qacem Echebbi…; the towns themselves are never named), and it is planted part by part as the country's landscape lies: a cork-oak wood
  on the hills of the north-west, wheat fields in furrows down the valley, where a stream winds
  to the sea, an orange grove on the cape, olives along its east coast, tufts of alfa on the
  steppe, palm groves round the oases, a water garden in the Arab way where the salt lakes lie
  across its middle (four quarters of lawns edged with flowers round orange trees, inside a
  clipped hedge, its two walks crossing between rills at a fountain), the dunes of the sand sea
  south of it, stone terraces on the hills and olives far apart on the coastal plain east of
  them, all in the map's own colours, with ponds fringed with reeds where its lakes are. The parts meet as
  landscapes do, their borders wandering and mingling over a pixel or two, not on ruled lines; a river (*Oued en-Nour*) that comes in from the west,
  flows round the garden's coast as its sea and goes on to the east, with stone quays (*Rsif
  el-Oued*) and bridges square across it, the souks bending to meet them end on, among them
  the grand bridge *Qantret en-Nour*; and a rampart with a gate (*bab*) wherever a souk meets it,
  twenty in all, at least 90 m apart. Landmarks, mosques,
  shops, cafés, gardens and the rest are drawn as small icons as you zoom in. The streets and the
  houses are laid out together: every souk and quay is lined with a row of shops or houses
  (numbered along it, odd on one side and even on the other) with a lane behind and an alley every
  few doors, meeting it at right angles; behind them the old houses stand several to a block; the landmarks, quarter mosques, schools, playgrounds and
  squares are regular rectangles with a street around them, framed by plots in the same way. No
  two small zones are laid out alike: each has its own size, plot width and street (sometimes
  wider, or a paved forecourt on one side), each side lined with separate plots, a row sharing
  walls or left open to the old houses, and some have a lane leading straight to them. Further
  out the lanes curve like an old town's. No street or the river ever runs through a house,
  a garden or a zone.
- **The map follows the visitor's time of day** (`public/js/daylight.js`): white walls and blue
  lanes like Sidi Bou Said by day, warm terracotta at dawn and dusk, gilded ink in the evening and
  fine lines late at night, fading from one look to the next over about an hour and a half. The
  sun-and-moon button picks a look by hand (remembered in that browser). The button beside it (or the C key)
  shows which pixels are claimed: the map fades back and every claimed pixel is outlined, so a
  photo of a lane or a garden is never mistaken for the map's own. Until you zoom in far enough to see the photos themselves, the claimed pixels
  also breathe slowly over the map (fading between half and full strength every few seconds;
  steady for visitors who prefer less motion), so the map shows through them. The search box at the top left (or the / key,
  `public/js/search.js`) shows the kinds of place (landmarks, the green garden, gates, bridges,
  souks, quarters, squares and fountains, mosques, schools, baths, gardens, car parks, cafés,
  restaurants, shops), each opening when clicked to its places, by name and with the quarter
  each is in. Typing keeps just the kinds holding what matches (by name, Arabic name or what it
  is), open. Every place in sight in the list has a dot on the map; the row under the pointer
  lights up its place, or all of a kind's, over their whole areas (the map gliding there if they
  are out of sight); picking a place flies there. No two places share
  a name: the shops, cafés, baths and houses of each kind are named in turn from poetic words,
  ladies (*Lalla Aicha*), families (*Ben Salah*) and men and their fathers (*Salah Ben Ali*). Names are shown in
  transliteration and Arabic. Free pixels show the map, names appear as you zoom in, and the
  address appears in photo captions (folded away until the caption is clicked), in the claim panel ("Your new address") and in shared-link arrivals.
  It is computed in the browser from the coordinates (`public/js/medina.js`), so the database
  doesn't store it. Changing the generator would move everyone's address, and a test guards it.
- **Shared links** (`/#p=x,y`, from "Copy link") arrive with a short animation, picked at random:
  gold coordinate lines crossing at the pixel, ripples spreading from it, or a spotlight finding
  it. Any drag, scroll, click or key skips straight to the photo.
- The "How it works" explanation appears the first time someone presses **Claim pixels** (and any
  time from the "How it works" button), not when they arrive. Visitors can **like** photos.
- **Buyers** pick free pixels, upload photos and a note, and pay **$1 per pixel** with Stripe.
  They can put one photo in each pixel, or spread one photo across a rectangular block.
- **Or they buy a whole shop.** The medina's square-built shops are for sale
  (199 of them: those whose plots fill nine tenths or more of the rectangle round them, square
  to the map), marked in gold, inside and walls. A click on one picks all of it but its walls,
  the ring of pixels along its edge, which stay the map's and can't be claimed. Buyers give the
  shop a name, say what it is (café, restaurant, shop, bakery, spices, books, design,
  IT, research or other), pick its colour and add a website if they like, and optionally a
  description, opening hours, a contact and up to 4 more photos for its gallery; they spread one
  photo (or a text) across it and pay with Stripe. A shop is priced as a business listing: a
  **$49 listing fee**, then **$5 a pixel** for the largest rectangle inside the shop and **$2.50**
  for any other pixels of a shop not quite rectangular (a typical shop of 24 pixels: about $169).
  While it is being paid for, it is grey. A shop for sale is sold only whole: single pixels and
  blocks keep off it and its walls. The server builds the same map (`src/shops.js`) to check
  each order, and for a shop reserves, paints and tiles only its inside.
- **What a shop gets** over the same pixels bought one by one (listed in the claim panel, under
  "What a shop includes"):
  - its walls in its owner's colour, glowing at night, and a pin with its kind's icon and its name
    from much further out than the map's own labels (click it for its card);
  - a card with a drawn shopfront (its name on the sign, an awning in its colour, its icon in
    the window), its description, hours, contact, gallery and a **Visit website** button;
  - a place under **Businesses** at the top of the map search, findable by name or kind;
  - **Walk here** directions from anywhere, and the guided walk stops at the shops near its way
    (and says which shops a walk passes);
  - more time in the photo tour (12 s instead of 7 s) and about a third of the tour's stops,
    whatever its size; one live shop is **shop of the day** (the same for everyone, a new one
    each day), in the header and as the tour's first stop;
  - its own link, `/s/<shop>` (the site, with the shop's name, text and photo for link previews;
    `#shop=<shop>` works too), and a QR code of it to download or print as a window sign;
  - a private **edit link** (`/#edit=<id>.<key>`) to change its details, photo and gallery at
    any time, with its views and website clicks over the last 7 days (each visitor counted once
    a day). There is no email service, so the buyer sees the link right after paying (the
    browser also remembers it, under **My shop**); the server keeps only a hash of the key.
- **Bigger shops get more** (`public/js/tiers.js`, shared by the server and the browser). A shop
  is a **stall** (under 30 pixels inside its walls), a **shop** (30–199) or a **grand shop**
  (200 and up):

  | | Stall | Shop | Grand shop |
  |---|---|---|---|
  | Pin and name on the map from | close up (zoom 2) | mid zoom (0.9) | the whole wall |
  | Photo tour stop | 10 s | 14 s | 20 s, with its gallery as a slideshow |
  | Gallery | 2 photos | 4 photos | 12 photos |
  | Offer, menu or price list, up to 3 more links | – | ✓ | ✓ |
  | Visitor stats | 7 days | 90 days, by source, as CSV | 90 days, by source, as CSV |
  | Names the nearest lane after itself | – | – | ✓ |

  The shops' share of the photo tour and the shop of the day are picked with odds in proportion
  to what was paid for each shop, so bigger shops come up more often. Grand shops are listed
  first under Businesses, the guided walk stops at them from further off, and walking
  directions name them first. A lane named by a grand shop (the nearest one no earlier grand
  shop has named) shows its name in addresses, map labels, walking directions and the search.
  Visitor sources: the map, search, photo tour, zoomed in on the wall, its own link, its QR code
  (which links with `?qr=1`).
- **Featured** (`$49`): any stall or shop can be featured, at checkout or later from its owner's
  page (a checkout of its own, an order with layout `feature`), to be *seen* like a grand shop:
  on the map from the whole wall, first in the search, on the walks and for 20 seconds in the
  tour. Its gallery, card, stats and naming rights stay those of its size.
- **You** get an admin page with revenue, a report queue, one-click removal and refunds.

---

## 1. Run it on your computer (5 minutes)

You need [Node.js 22 or newer](https://nodejs.org).

```bash
npm install
cp .env.example .env
npm start
```

Open http://localhost:3000. With no Stripe key the site runs in **test mode**: checkout is
simulated, so you can try the whole flow (select pixels → upload → "pay" → photo appears).

Want a populated wall to play with? Stop the server and run:

```bash
npm run seed                       # ~1,500 generated photos + 8 blocks + 20 shops
npm run seed -- --pixels 0 --blocks 0 --shops 0 --texts 60   # add demo text tiles (restart the server after seeding)
npm run seed -- --photos ~/Pictures/some-folder   # use your own photos
```

Start a fresh wall at any time by deleting the `data/` folder.

To open the admin page at http://localhost:3000/admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, restart,
and sign in on the login page (leave `ADMIN_EMAIL` empty to use the name `admin`). Sessions last 12 hours; use *Sign out* when done.

## 2. Connect Stripe

1. **Create a Stripe account** at https://dashboard.stripe.com/register. Stripe must support the
   country your business is registered in: check https://stripe.com/global (Denmark has long been
   supported; Tunisia was not, last time I knew).
2. **Test keys first.** In the dashboard, switch on *Test mode*, go to *Developers → API keys* and
   copy the secret key (`sk_test_…`) into `.env` as `STRIPE_SECRET_KEY`.
3. **Webhooks on your computer.** Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run:
   ```bash
   stripe login
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```
   It prints a signing secret (`whsec_…`). Put it in `.env` as `STRIPE_WEBHOOK_SECRET` and restart.
4. **Buy a pixel** with the test card `4242 4242 4242 4242`, any future date, any CVC.
5. **Production webhook.** Once the site is online, go to *Developers → Webhooks → Add endpoint*:
   - URL: `https://YOUR-DOMAIN/api/stripe/webhook`
   - Events: `checkout.session.completed`, `checkout.session.expired`,
     `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`
   - Copy that endpoint's signing secret into `STRIPE_WEBHOOK_SECRET` on the server.
6. **Go live.** Activate your account, then swap in the live key (`sk_live_…`) and the live
   webhook secret.

Useful dashboard settings: enable the payment methods you want (cards, Apple Pay, Google Pay,
MobilePay…) under *Settings → Payment methods*; turn on customer receipt emails under
*Settings → Emails*.

### How payment works

```
Buyer selects pixels ──► POST /api/orders ──► photos processed, pixels RESERVED (≈30 min)
                                          └─► Stripe Checkout session (pixels × $1)
Buyer pays on Stripe ──► webhook checkout.session.completed ─┐
                     └─► buyer returns to the site ───────────┴─► order PAID → pixels live
Buyer gives up       ──► session expires / cancel button ──────► pixels released, nothing charged
```

- Both the webhook and the success page can publish an order; whichever comes first wins and the
  other is a no-op, so a slow webhook never leaves a buyer waiting.
- Two people can never pay for the same pixel: pixels are reserved before checkout starts. In the
  rare case a payment arrives after its reservation lapsed *and* someone else took a pixel, the late
  buyer is refunded automatically.
- Delayed payment methods (e.g. bank debits) keep the pixels reserved until Stripe confirms.

### About the $1 price and fees

Card fees are roughly a fixed 25–30¢ plus a few percent per payment (see https://stripe.com/pricing
for your country), so a single-pixel purchase
loses about a third to fees, while a 100-pixel purchase loses only ~3%. If that matters, raise the
price, nudge buyers toward blocks, or add a minimum order size. A whole shop, a $49 listing plus
some tens of pixels at $2.50–5 each, loses only about 2%.

`STRIPE_AUTOMATIC_TAX=true` lets Stripe Tax add VAT / sales tax at checkout (enable Stripe Tax in the
dashboard first). Whether and where you must collect tax depends on your situation; check with an
accountant.

## 3. Put it online

The app is a single Node.js process. Everything it stores lives in the `DATA_DIR` folder
(SQLite database, photos and zoom tiles), so any host with a persistent disk works.

### Option A: a small VPS with Docker (recommended, ~$5/month)

On a fresh Ubuntu server (Hetzner, DigitalOcean, …) with Docker installed and your domain's DNS
pointing at it:

```bash
git clone <your repo> million-pixel && cd million-pixel
cp .env.example .env
#   BASE_URL=https://your-domain.com
#   STRIPE_SECRET_KEY=sk_live_…   STRIPE_WEBHOOK_SECRET=whsec_…
#   ADMIN_EMAIL=you@example.com   ADMIN_PASSWORD=<something long>
DOMAIN=your-domain.com docker compose up -d --build
```

Caddy (included) gets and renews the HTTPS certificate automatically. In production the server
refuses to start without `STRIPE_SECRET_KEY`, so a missing key can never hand out free pixels.

### Option B: Render, Railway or Fly.io

Deploy the `Dockerfile`, attach a **persistent volume at `/app/data`**, set the environment
variables from `.env.example` (plus `TRUST_PROXY=1`), and point the Stripe webhook at the app's
URL.

### Backups

Back up `DATA_DIR` regularly. For a consistent copy of the database while the site is running:

```bash
sqlite3 data/wall.sqlite ".backup data-backup.sqlite"
```

The `tiles/` folder can always be regenerated from the photos, but `uploads/` and the database
cannot.

## 4. Running the wall

- **/admin** shows revenue, open reports, recent photos and all orders.
- Visitors can **report** a photo from its info card. Reported photos appear at the top of the admin
  page, where you can dismiss the report or **remove** the photo (optionally refunding the buyer
  for those pixels). Removed pixels become free again.
- Likes need no account: each browser gets an anonymous visitor cookie and can like a photo once.
  Someone who clears their cookies can like again, so treat like counts as a fun signal, not a vote.
- Edit `public/terms.html` before launch: it is a template with placeholders in [brackets].

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `BASE_URL` | `http://localhost:3000` | Public URL, used for Stripe redirects |
| `STRIPE_SECRET_KEY` | – | Empty = test mode (simulated payments) |
| `STRIPE_WEBHOOK_SECRET` | – | Signing secret of your webhook endpoint |
| `STRIPE_AUTOMATIC_TAX` | `false` | Let Stripe Tax add VAT/sales tax |
| `PRICE_PER_PIXEL_CENTS` | `100` | Price of one pixel (single pixels and blocks) |
| `SHOP_BASE_PRICE_CENTS` | `4900` | Listing fee of a shop for sale (its card, gallery, link, edits and stats) |
| `SHOP_PRICE_PER_PIXEL_CENTS` | `500` | Plus: price of a pixel in the rectangle inside the shop |
| `SHOP_PRICE_PER_EXTRA_PIXEL_CENTS` | `250` | Plus: price of any other pixel of a shop not quite rectangular |
| `SHOP_FEATURED_PRICE_CENTS` | `4900` | Featuring a stall or shop: seen like a grand shop |
| `CURRENCY` | `eur` | Any Stripe currency |
| `ADMIN_EMAIL` | – | Login email for `/admin` (empty = the name `admin`) |
| `ADMIN_PASSWORD` | – | Enables `/admin` (login page, 12-hour session) |
| `MAX_PIXELS_PER_ORDER` | `10000` | Most pixels one order can buy: single pixels, a block or a shop |
| `MAX_UPLOAD_MB` | `15` | Per photo (photos are shrunk in the browser first) |
| `MAX_NOTE_LENGTH` | `500` | Characters per note |
| `MAX_PENDING_ORDERS_PER_IP` | `3` | Open checkouts per visitor (IPv6: per /64) |
| `MAX_RESERVED_PIXELS` | `100000` | Pixels held in open checkouts at once, site-wide |
| `DATA_DIR` | `./data` | Database, photos and tiles |
| `TRUST_PROXY` | – | `1` behind one reverse proxy |
| `ALLOW_TEST_MODE_IN_PRODUCTION` | `false` | The server refuses to run without Stripe in production unless this is set |

## How the wall is drawn

| Layer | What | When |
|---|---|---|
| medina map | the streets and houses under free pixels, built in the browser (`medina.js`) | always |
| `colormap.png` | 1000×1000 image, one average colour per pixel (transparent = free) | always |
| `/tiles/{z}/{y}/{x}.webp` | 256×256 tiles; at zoom `z` every pixel is 2^z screen pixels | zoomed in close (see below) |
| `/media/{id}.webp` | the part of the photo on the wall: a centred square for single pixels, the block's shape for blocks, the box round a shop's inside for shops (max 1000×1000) | in the info card and spotlight |
| `/media/{id}-g{n}.webp` | a shop's gallery photo n (1–2, 4 or 12 by its tier), any shape (max 1000 px a side) | on its card and captions, a grand shop's in the tour |

How sharp a photo looks depends on the size of the *whole photo* on screen, so a single pixel
and a large block follow the same rule: below a long side of about 48 screen pixels it shows one
average colour per wall pixel, then a mosaic that gets finer as you zoom in, and from about 192
screen pixels it is sharp. Blocks are drawn from their display photo while they are mosaics and
from the zoom tiles once sharp, so they stay crisp at any zoom (`/api/state` lists them).

Photos uploaded before this version kept the whole picture; `npm run crop-displays` crops them once.

When a purchase completes, the server cuts one 256 px tile per pixel from the photo, then rebuilds
only the affected tiles at each lower zoom level. Browsers cache tiles forever and refetch only
the 32×32 blocks whose version changed.

At full capacity (a million photos) expect roughly 10–15 GB of tiles and ~100 GB of photos. Well
before that, put a CDN such as Cloudflare in front (tiles are immutable and cache perfectly) and
consider moving `uploads/` and `tiles/` to object storage.

## Tests

```bash
npm test
```

Runs the payment flow against a fake Stripe API: checkout parameters, webhook signatures,
duplicate events, success-page fulfilment, cancellation, late-payment refunds (including a Stripe
outage during the refund), delayed payment methods, admin protections and input validation.
Then checks that all million medina addresses are unique, that known addresses haven't moved, and
that the map's look follows the time of day.

## Project layout

```
src/
  server.js     HTTP routes
  shops.js      the shops for sale (from the same map the browser draws) and their prices
  listing.js    a shop's listing: owner edits, visitor stats, QR code, its own page /s/<shop>
  social.js     spotlight and likes
  orders.js     reservations, publishing, removal
  payments.js   Stripe Checkout, webhooks, refunds
  images.js     photo validation, average colours
  tiles.js      zoom tile pyramid
  wall.js       colour map and cache versions
  admin.js      admin API (basic auth)
public/         the website (vanilla JS, no build step)
admin/          the admin page
scripts/seed.js demo data
test/           payment flow tests with a fake Stripe server, medina address tests
```

## Go-live checklist

1. **Free pixels:** every visitor can claim `FREE_PIXELS_PER_VISITOR` (default 5) single pixels or block pixels without paying. Shops and featuring are always paid. Counted per browser and per network address.
2. **Stripe account:** create it in a country Stripe supports, then copy the *live* secret key into `STRIPE_SECRET_KEY`.
3. **Payment methods:** Checkout offers whatever is turned on in the Stripe Dashboard (Settings, Payment methods): make sure Cards, Apple Pay and Google Pay are on. Apple Pay shows in Safari on Apple devices, Google Pay in Chrome with a saved card; both need HTTPS.
4. **Webhook:** in Stripe (Developers, Webhooks) add `https://YOUR-DOMAIN/api/stripe/webhook` for `checkout.session.completed`, `checkout.session.expired` and `checkout.session.async_payment_*`, and put its signing secret in `STRIPE_WEBHOOK_SECRET`.
5. **Server:** set `NODE_ENV=production`, `BASE_URL=https://YOUR-DOMAIN`, `TRUST_PROXY=1`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, then `docker compose up -d` (Caddy gets the HTTPS certificate for `DOMAIN`).
6. **Try it:** make one real $1 purchase with your own card, then refund it from `/admin`.
7. **Backups:** run `npm run backup` daily (cron) and copy the whole `data/` folder off the server.

### First run without a domain (testing)

Caddy needs a hostname to get an HTTPS certificate. Before you own a domain, use a free one that points at your server's IP:
`SERVER-IP-with-dashes.sslip.io` (for 203.0.113.10 that is `203-0-113-10.sslip.io`). Use it for `DOMAIN` and `BASE_URL`, with Stripe **test** keys.
When you buy the real domain, change `DOMAIN`, `BASE_URL` and the Stripe webhook URL, then `docker compose up -d` again.
