# Affordi

Affordi answers one focused question: **How long do I need to work to afford this?** Enter a price to translate its cost into working time, days, and a secondary share of take home pay. Mark a price as paid every workday, weekly, monthly, or yearly to see what a habit or subscription costs over time. Use pay left after monthly costs optionally evaluates a purchase against disposable pay, while the default remains a work-time equivalent of total take-home income. A one time price also says when you will have earned it, working from now through your schedule, such as "Earned by 9:46 AM tomorrow".

The Earnings page turns the same question around and counts what you earn as it happens. A 24-hour pay equivalent grows from midnight, as if a week of pay were spread over all 168 hours; its label distinguishes this equivalent from actual work earnings. A second total grows only during paid work hours, using the same rate as the monthly total, and says when work starts, how much is left, or that today is a day off. A third total shows how much of this month's pay you have worked for: it moves only during paid work hours. Monthly and yearly salaries are allocated across the actual scheduled hours of the calendar month, so daily earnings reconcile with the full monthly salary. Hourly and weekly pay use a constant hourly rate and a monthly target based on that month's scheduled hours. The rate table remains explicitly labeled as average pay rates. Below, a table breaks pay down per second, minute, hour, and day both ways, with the shared weekly, monthly, and yearly totals. Amounts can be hidden with one tap, and the page remembers that choice on the device.

The Monthly page keeps everything you pay each month in one place. At the top, one total adds the fixed costs still paid this month to the bills of an average month, in work time and as a share of take home pay, with the two parts named below it, and what is left each month and per day, or the shortfall when the month costs more than pay. The monthly bill estimate is the average of recorded monthly totals in the last twelve months. Blank months are unknown; recorded zeroes participate in the average. The Earnings page shows how much of this month's average bills and fixed costs the pay earned so far covers.

Bills change from month to month, such as electricity, water, or heating, and are entered month by month. A column chart shows the last twelve months against their average and picks the month shown below it. Each column stacks the bills in the order they were added, each in its own color, and once two bills have amounts a key names them; past eight, the rest share a gray part named Other. Arrows step through the months too, and the month's name opens a list of every retained month that marks the ones without amounts. The month lists every bill beside its color with a field for its amount, saved as soon as a valid amount is entered, and its total at the end: Enter moves on to the next bill, zero records a month with no charge, and clearing a field removes that month's amount. When a bill paid two months ago has no amount for last month, a note names it with a button that opens last month at the first missing amount. Each bill shows its average over the months with amounts in the last year and how the month compares with it. An expandable data table provides each bill's amount in every chart month without relying on colors. A bill is added with a name and, if it has arrived, an amount for any retained month, this month first; it can be renamed or deleted from its edit button.

Fixed costs recur on a steady cadence, such as rent, a mortgage, loans, insurance, or subscriptions. Each has a name, an amount billed monthly, quarterly, or yearly (shown by its monthly equivalent in the list and monthly total), and for loans an optional month of the first and the last payment; before the first payment and after the last one it does not count toward the current month. Each cost shows its work time and share of pay. With a last payment it shows what is left to pay, counting this month's payment; with a first payment it shows what is already paid and a bar of its progress. A card adds up what is left to pay on all loans and shows what is paid on them once each has a first payment and the month the last one ends. Only a cost with a last payment counts as a loan, so a subscription that keeps going never does.

Settings describe work as a start time, an end time, unpaid break minutes, and the work days of the week. Overnight shifts belong to the day they start. Different hours by day enables individual shifts and breaks, with overlapping shifts rejected. Live estimates distribute the unpaid break proportionally through a shift because its exact start time is not specified. Weekly hours and work days follow from them, so the calculator and the earnings page use one schedule.

Affordi has no account, backend, analytics, advertising, or tracking. Income settings, fixed costs, and bills stay in `localStorage` on the device, a reset erases all of them, and the installed app works offline. On this device, available before setup and from Settings, explains privacy and exports a versioned JSON backup. Import validates the complete file and asks before replacing saved data. Backup files contain financial information and should be kept private. Tabs and the installed app synchronize changes; Web Locks serialize writes and record edits merge with the newest saved values. A currency change requires explicit confirmation because it changes the denomination of every saved amount without exchange conversion.

## Stack

- React 19, TypeScript 7, and Vite+ (`vp` — unifying Vite 8/Rolldown, Vitest 5, Oxlint, Oxfmt, and cached parallel task running)
- Native CSS, split by responsibility, with `light-dark()` color tokens and container queries
- The platform system font, so no font file delays the first paint
- Lucide React for the small icon set
- `vite-plugin-pwa` with a generated Workbox service worker
- Vitest (split Node domain and `vmThreads` jsdom projects) and React Testing Library
- Playwright on Chromium, Firefox, and WebKit, with axe accessibility checks
- jactionlint, React Doctor, and Fallow
- Lighthouse CI and semantic-release

Exact Node and pnpm versions are declared in `mise.toml`. Application dependencies are pinned exactly.

## Development

Install [mise](https://mise.jdx.dev/), then:

```sh
mise install
pnpm install --frozen-lockfile
pnpm dev
```

The install configures the committed Git hooks through `core.hooksPath` when the checkout contains `.git`.

### Commands

```sh
pnpm dev             # Development server (vp dev)
pnpm build           # Type check and production build (vp build)
pnpm preview         # Preview the production build (vp preview)
pnpm test            # Unit and component tests (vp test)
pnpm test:coverage   # Tests with coverage
pnpm test:e2e        # Chromium, Firefox, and WebKit
pnpm test:a11y       # Browser accessibility flows
pnpm test:pwa        # Chromium offline and service worker flow
pnpm check           # Format, type-aware lint, and type check (vp check)
pnpm lint            # Oxlint with type aware React checks (vp lint)
pnpm lint:fix        # Apply safe lint fixes
pnpm run doctor        # React correctness, security, and architecture audit
pnpm run doctor:design # Focused React UI design audit
pnpm fallow:check      # Deterministic dead code CI gate
pnpm fallow:audit      # Structural review using measured coverage from pnpm verify
pnpm lint:actions      # GitHub Actions validation
pnpm format          # Write Oxfmt formatting (vp fmt)
pnpm format:check    # Verify formatting
pnpm typecheck       # Strict TypeScript
pnpm verify          # Parallel cached quality gates (vp run verify)
pnpm run ci          # All local CI gates, including browsers and Lighthouse
pnpm lighthouse      # Lighthouse assertions for speed, accessibility, and SEO
```

With pnpm 12, bare `pnpm ci` is the package manager's frozen install alias. Use `pnpm run ci` for Affordi's quality script.

## Architecture

- Pure functions calculate hourly income, work duration, earning rates, today's progress through the workday, and localized presentation.
- One React state owner coordinates 2-step setup (with schedule presets and live weekly hours), the three pages, fixed costs, bills, and the native settings dialog.
- Navigation returns each page to the top and keyboard navigation focuses its heading. Cost uses a two-column studio layout on desktop with quick price chips and one-tap saving of recurring prices to fixed costs. Earnings highlights live work earnings with a workday timeline, links costs coverage to Monthly, and frames average pay rates in a card. Monthly shows totals with an income allocation bar, switches cleanly between bills and fixed costs on mobile, puts bill entry before a styled collapsible chart with a live month readout, and uses two columns on desktop.
- The Cost, Earnings, and Monthly pages are linked by URL hash (`#cost`, `#earnings`, `#monthly`), so each has its own address, title, and history entry without a router. Links to the former Fixed costs and Bills pages open the Monthly page. Their tabs sit in the top bar, or in a tab bar fixed to the bottom of the screen on a phone, with an icon over each label within reach of a thumb. The settings button shows only its icon. React `Activity` keeps a hidden page's state, such as a typed price, and stops its timers.
- Fixed costs and bills are added and edited in a native dialog that rises from the bottom on a phone, and bill amounts are typed straight into the month they belong to. While a long dialog such as Settings scrolls, its title and close button stay at the top and Cancel and Save at the bottom, unless the screen is too short for both. Each list is validated at its own versioned storage boundary, and malformed or repeated entries are dropped one by one instead of losing the whole list. Fixed costs saved before first payments existed load without one. A bill keeps at most its 120 newest monthly amounts.
- Live totals show the currency's usual decimals, rounded down so they never run ahead, and refresh once a second. They are never announced by screen readers on each change.
- Versioned settings are validated from `unknown` at the storage boundary; malformed or older data recovers safely. Saves from before work times get a Monday-first schedule from 9:00 built from their weekly hours, and new saves keep weekly hours beside the schedule so an installed version that has not updated yet still reads them.
- English, German, French, Italian, and Serbian are built in without a runtime i18n dependency. Changing language reformats valid numeric drafts without changing their value, and validation messages follow the preview language. A stable branded loading shell stays visible while initial locale copy loads. Until a language has loaded, the app shows English rather than a mix of both.
- Light, dark, and system appearance preferences use CSS custom properties.
- Small animations show what changed: a page slides in from the side of its tab, a row settles into place and glows for a moment once it is saved, meters and bars grow, a sheet rises on a phone, and buttons give a little when pressed. Text fades in only with a whole page, never on its own. They live in `motion.css` and do not run when reduced motion is requested.
- Hourly pay is compared with a full working week, because a share of one hour of pay is not a useful reference.
- Screen readers hear the result once typing pauses, instead of after every keystroke.
- There is no router, state library, request library, schema library, or backend.

## Quality and automation

The precommit hook runs formatting, source and workflow linting, TypeScript, and unit tests. The prepush hook runs the main verification suite. `pnpm run ci` adds dependency audit, all three browser engines, accessibility, PWA flows, screenshot comparisons, and Lighthouse when a change that affects releases needs the complete local pipeline.

Pull requests and pushes to `main` run the same gates in GitHub Actions. A pull request title check lints the title as the squash commit title it becomes, with its `(#N)` suffix, and runs again whenever the title is edited. Required checks protect `main`, actions are pinned to immutable commits, jactionlint validates workflow syntax, Fallow gates dead code and audits risk in changed code, and CodeQL scans the repository. Screenshot tests use the system-installed DejaVu Sans as a deterministic Linux fixture, without changing the application's system-font choice. Every browser run compares phone screenshots to reviewed baselines and uploads the Playwright report as audit evidence. Renovate proposes weekly dependency and action updates without automatic merging.

The browser and Lighthouse jobs use Microsoft's Playwright image pinned by digest, with browsers and system libraries already installed. Its version follows `@playwright/test`; Renovate groups their updates. The jobs mount the runner's DejaVu fonts read-only for the screenshot fixture. This keeps browser verification independent of Ubuntu package mirrors.

Advisories are published at any time, so the gates are split to keep them from failing unrelated work. Every run audits production dependencies, and a change to `package.json`, `pnpm-lock.yaml`, or `pnpm-workspace.yaml` must pass a full audit of all dependencies. A daily dependency audit workflow runs the full audit on `main` and fails when a new advisory appears, and weekly Renovate lockfile maintenance pulls in patched transitive versions once they pass the seven day release age. Packages that pin a vulnerable version exactly are raised with a scoped override in `pnpm-workspace.yaml`.

Lighthouse must score 100 for accessibility, best practices, SEO, and agentic browsing and at least 90 for performance across three runs, with the largest paint under 2 seconds, total blocking time under 200 ms, and layout shift under 0.1. Those three limits guard what users notice, so a score of 99 rather than 100 does not hold back a release. The first screen ships as one HTML file with its script and styles inlined, while the post-setup workspace, backup dialog, and non-English locale files load on demand: returning visits fetch their language and workspace in parallel while the branded shell is visible, first-time visits warm the workspace on step two, additional languages warm when Settings opens, and Workbox precaches every chunk for offline use. The build reports the gzipped size of the first screen's script, all JavaScript, and CSS without limiting it; Lighthouse checks what users notice instead. The built app also validates its `llms.txt` agent summary before deployment.

After all `main` checks pass, semantic-release creates the appropriate tag and GitHub Release from Conventional Commits. The final job downloads the exact artifact produced by validation, deploys it to the protected Cloudflare Pages environment, and verifies every published file plus critical security headers. A daily production smoke workflow detects later drift or availability failures.

## PWA

The generated Workbox service worker precaches the complete application shell and registers once the page has loaded. Settings and calculations remain available offline. While the app is open and online it checks for a new version every hour, and updates are installed through an in app prompt so an active calculation is never reloaded unexpectedly.

For a local installation check:

```sh
pnpm build
pnpm preview --host 0.0.0.0
```

The iOS home screen icon is bundled with a content hash. iOS keeps an icon by its URL, so a new hash makes the next installation fetch the new artwork instead of reusing a cached one. An icon that is already on the home screen does not change; remove it and add Affordi again to see new artwork.

Every form field uses text of at least 16px, because iOS zooms into a focused field with smaller text. A browser test keeps this true.

Automated checks validate the manifest, icons, service worker, cache rules, offline reload, and critical accessibility flows. Meaningful PWA changes should also be checked on a current iPhone or iPad because browser automation cannot fully reproduce the installed iOS lifecycle.

## Cloudflare Pages

Production: [affordi.pages.dev](https://affordi.pages.dev)

Affordi is a static application hosted on the Cloudflare Pages free plan. GitHub Actions owns deployment through the Direct Upload project named `affordi`, which prevents a hosting build from bypassing CI.

The deployment requires:

- Repository variable `CLOUDFLARE_PROJECT_NAME=affordi`
- Repository secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`
- A Cloudflare token limited to Pages Read and Edit for the selected account

Cloudflare provides HTTPS and Brotli compression. Hashed assets and the hashed Workbox runtime are cached for one year, while HTML, the manifest, and the service worker revalidate safely. A custom domain can be attached without adding a server.
