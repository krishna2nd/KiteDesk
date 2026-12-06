# KiteDesk — NW.js Zerodha Kite DOM Harvester & Custom Dashboard

Desktop NW.js application that opens `https://kite.zerodha.com` in **full desktop mode** (no web API calls), detects post-login success, navigates to `https://kite.zerodha.com/positions`, and harvests all data directly from the DOM (`#page-content.positions` and `table[aria-label="Positions"]`):

1. **User Name & Client ID** (scraped from Kite's authenticated top bar DOM)
2. **Current NIFTY 50 Level & Change** (scraped from `.pinned-instruments .instrument-widget`)
3. **Positions & Total P&L** (scraped directly from `table[aria-label="Positions"]` rows: `td.product`, `td.instrument .tradingsymbol`, `td.exchange`, `td.quantity`, `td.average-price`, `td.last-price`, `td.pnl`, `td.change-percent`, and `tfoot` Total P&L)

## How to Run

1. Download **NW.js SDK** (v0.86+) from https://nwjs.io/downloads/
2. Place these files inside a folder named `kitedesk-nwjs/`
3. Launch with NW.js:

```bash
/path/to/nwjs-sdk/nw ./kitedesk-nwjs
```

4. Sign in with your Zerodha Kite credentials and 2FA/TOTP in the full-desktop Kite view.
5. Once logged in, the app automatically opens `/positions`, scrapes the Positions DOM every 2 seconds without making any external API requests, and populates your Custom Dashboard (click **Scrape DOM Now** or **Show Custom Dashboard** anytime).
