# Leaf & Ember

A one-page shop for an organic loose-leaf tea brand with a tasting room in
Deerfield Beach, in Broward County, Florida. Plain HTML, CSS and JavaScript with
no build step and no dependencies.

Kerbens Prospere of Deerfield Beach made it with Claude as a school project. The
shop is made up. The About me section near the bottom says so and introduces
Kerbens, and the footer credits the project.

```
tea-shop/
  index.html    the page, meta tags and JSON-LD (Store and 8 Products)
  styles.css    design tokens on :root, then one section per part of the page
  script.js     cart, filters, quiz, steep timer, forms, opening hours
  images/       WebP photos, share image, touch icon, CREDITS.md
```

## Run it

```sh
cd tea-shop
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` straight from disk works
too. Either way the font comes from Google Fonts, so you need a connection for
Archivo to load.

## Design notes

The page should look like a small shop made it: square photos, one typeface, and
motion only when you click something.

- **White, forest green and one orange.** White paper, moss green `#1d5235` for
  buttons and bands, pale matcha `#e3edd9` behind the brewing guide, and ember
  orange `#c84516` kept for small marks: the logo, the map pin and the cart
  count. All are tokens on `:root`, and the text colors pass WCAG AA contrast.
- **One typeface.** Archivo sets everything. Headings use its wide cut
  (`font-stretch: 112%`) in bold, like the label on a tea tin. Body text stays at
  normal width with a 1.6 line height.
- **Plain shapes.** Photos and panels have square corners. Buttons, chips and
  form fields get a 3 px radius.
- **Charts that carry real numbers.** The regions ridge plots each region's
  highest farm at its true altitude. Each brewing card shows the color of its
  tea, and the timer cup turns from water to that color as the tea steeps.
- **Motion when you act.** The page doesn't animate on load or on scroll. The
  cart count bumps when you add a tea, filtered teas slide in, and the drawer,
  dialog, toast and timer open with a short slide. Under
  `prefers-reduced-motion` those stop too.
- **Previews that tell the truth.** With no newsletter, booking or checkout
  service connected, each form checks its input and then says plainly that
  nothing was sent.

## Connect the services

Edit `CONFIG` at the top of `script.js`:

| Setting | What it does |
| --- | --- |
| `checkoutUrl` | Where "Check out" sends people. A plain link can't carry the cart's contents, so for a real store create a Stripe Checkout Session or a Shopify cart from the cart lines on a small server and point this at that. |
| `newsletterEndpoint` | Receives `POST { email }` as JSON. Any 2xx response counts as a sign-up. |
| `bookingEndpoint` | Receives `POST { name, email, date, time, guests }` as JSON. |
| `shopTimeZone` | The opening-hours badge and the booking form both run on this clock. |
| `shopPhone` | Shown when a booking can't be sent. |
| `freeShippingFrom` | The threshold for the free-shipping meter in the cart. |

Opening hours live in the `#hours` list as `data-days`, `data-open` and
`data-close` attributes (24-hour, so `17.5` means 5:30 pm). Tasting slots carry
their start hour in `data-start`. Each product's price, name and quiz tags live in
`data-*` attributes on its card, so you edit them in one place.

## Replace before launch

Everything below is sample content written for this mock-up.

- **Reviews and the grower's quote.** Priya, Marcus, Hana and Chen Mei-hua are
  invented. Publishing invented reviews misleads customers and breaks the FTC
  rule on fake reviews. Use real ones with permission, or cut the section.
- **Claims about the business.** "Certified organic", the lab residue tests,
  eleven farms, the 2019 founding and the 2.4× auction price all need to be true
  before they go live. In the US, "certified organic" also requires USDA
  certification.
- **Contact details.** The Hillsboro Boulevard location by the Deerfield Beach
  pier, the 555 phone number, the email address, the Instagram and YouTube
  handles, and the `leafandember.com` URLs in the meta tags and JSON-LD.
- **Footer pages.** The Shipping, Privacy, Terms and Accessibility links point
  to pages that don't exist yet.
- **Photos.** Unsplash and Pexels placeholders, listed in `images/CREDITS.md`.
  The Dian Hong and Moonlight White photos don't show those teas, and the region
  photos show other farms in those regions.
- **Prices and hours.**

## What was tested

Checked in Chromium with Playwright and axe-core 4.10:

- Widths 375, 768, 1280 and 1600 px: no sideways scrolling, no broken images,
  no console errors.
- axe-core: zero violations on the page at 375 and 1280 px, in the open cart,
  in the booking dialog showing errors, and on the steep timer.
- 84 scripted checks: cart add, quantity, remove, saved cart, the one-box limit
  on subscriptions, filters, every quiz path and the Back button, the timer's
  pause, resume and finish, newsletter and booking validation, the mobile menu,
  the skip link, a corrupt or blocked localStorage, no animation on load or
  scroll, and reduced motion.
- 15 regression checks for the code-review fixes. The 12 that target a bug all
  fail on the code from before the fixes, and all 15 pass now.

## Next steps

1. Swap in real photos, reviews and business details.
2. Connect checkout, the newsletter and bookings through `CONFIG`.
3. Self-host Archivo as a WOFF2 subset to drop the Google Fonts request.
4. Give each tea its own page with full brewing notes and Product markup.
5. Add browser tests (Playwright and axe-core) to CI so later edits keep the
   cart, forms and contrast working, and test in Safari and Firefox too. The
   checks above ran in Chromium only.
