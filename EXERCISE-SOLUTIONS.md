# Exercise Solutions (1–4)

This document describes the changes made to fix the four Spartacus interview exercises in `my-spartacus-app/src/app/interview/`, how each fix works, and how to verify it on the product details page (PDP).

**Test URL:** [http://127.0.0.1:4200/electronics-spa/en/USD/product/553637/NV10](http://127.0.0.1:4200/electronics-spa/en/USD/product/553637/NV10)

**Run the app:**

```bash
cd my-spartacus-app
npm install
npm run start
```

On Windows, if `localhost:4200` does not load, use `http://127.0.0.1:4200/` (the project is configured to bind to `127.0.0.1`).

---

## Overview

| Exercise | Component / area | Problem | Fix (summary) |
|----------|------------------|---------|----------------|
| 1 | Configure product button | Hardcoded Spanish label | Spartacus i18n key + `provideConfig(I18nConfig)` |
| 2 | Product badge outlet | Stock never shown | Request `PRICE` and `STOCK` product scopes |
| 3 | Add to cart CMS slot | Custom button not shown | `provideConfig` instead of `provideDefaultConfig` for CMS mapping |
| 4 | Wishlist / dataLayer | Event fired but not in `dataLayer` | Correct push payload + reliable event listener |

---

## Exercise 1 — Configure product i18n

### Goal

Replace the hardcoded label `CONFIGURAR PRODUCTO` with the translation key `interview.productSettings.label` showing **CONFIGURACION DE PRODUCTO** on the configure-product button.

### Files changed

- `interview-custom-configure-product/interview-custom-configure-product.component.html`
- `interview-custom-configure-product/interview-custom-configure-product.component.ts` (already imports `I18nModule`)
- `interview.module.ts`

### What we changed

**1. Template — use the Spartacus translate pipe**

```html
<button class="btn btn-primary btn-block mt-2" (click)="addToCart()">
  {{ 'interview.productSettings.label' | cxTranslate }}
</button>
```

**2. Module — register the translation and CMS mapping**

In `interview.module.ts`:

- Map `ConfigureProductComponent` → `InterviewCustomConfigureProductComponent`.
- Add `InterviewCustomConfigureProductComponent` to the module `imports` array (required for standalone CMS components).
- Add `provideConfig` with `I18nConfig`:

```typescript
provideConfig(<I18nConfig>{
  i18n: {
    resources: {
      en: {
        interview: {
          interview: {
            productSettings: {
              label: 'CONFIGURACION DE PRODUCTO',
            },
          },
        },
      },
    },
    chunks: {
      interview: ['productSettings'],
    },
  },
}),
```

The resources are nested under the `interview` namespace so Spartacus/i18next can resolve the key `interview.productSettings.label` correctly when the `cxTranslate` pipe runs.

### How it works

1. Spartacus loads translations from `I18nConfig` into i18next namespaces (`interview` is one namespace).
2. The chunk config `interview: ['productSettings']` tells Spartacus which translation chunk to load for keys under `productSettings`.
3. `cxTranslate` resolves `interview.productSettings.label` at runtime and renders **CONFIGURACION DE PRODUCTO**.
4. The CMS slot `ConfigureProductComponent` renders our custom component instead of the default.

### How to verify

Open the PDP and find `app-interview-custom-configure-product`. The button text should be **CONFIGURACION DE PRODUCTO**, not `CONFIGURAR PRODUCTO` or the raw key `interview.productSettings.label`.

---

## Exercise 2 — Product badge price and stock

### Goal

Show formatted price and stock level below the product summary in `app-interview-product-badge`, with fallbacks **No price** / **No stock** when data is missing.

### Files changed

- `interview-product-badge/interview-product-badge.component.ts`
- `interview-product-badge/interview-product-badge.component.html`

The badge is already placed via `provideOutlet` on `ProductSummaryComponent` in `interview.module.ts` (no change needed there).

### What we changed

**1. Load both price and stock scopes**

```typescript
// Before — only price data is loaded from the API
this.currentProductService.getProduct(ProductScope.PRICE)

// After — price and stock are both available on the product model
this.currentProductService.getProduct([ProductScope.PRICE, ProductScope.STOCK])
```

**2. Template — display values and fallbacks**

- Price: `product.price?.formattedValue` (e.g. `$100.00`), else **No price**.
- Stock: `product.stock.stockLevel` when stock exists and `stockLevel` is not `null` (so `0` is valid), else **No stock**.

### How it works

Spartacus loads product data in **scopes**. Calling `getProduct()` without `ProductScope.STOCK` (or with only `PRICE`) means `product.stock` is never populated, even if the template is correct. Requesting `[ProductScope.PRICE, ProductScope.STOCK]` merges both slices into the product stream used by `toSignal()` in the component.

The outlet renders the badge immediately after the product summary on the PDP.

### How to verify

On the PDP, below the summary you should see two badges: formatted price and a numeric stock level. Products without price/stock should show the fallback labels.

---

## Exercise 3 — Replace Add to Cart

### Goal

Show the custom **AGREGAR AL PEDIDO** button (`app-interview-custom-add-to-cart`) instead of the default Spartacus `cx-add-to-cart` on the PDP.

### Files changed

- `interview.module.ts`
- `interview-custom-add-to-cart/` (component already implements add-to-cart via `ActiveCartFacade`)

### What we changed

**Use `provideConfig` for the CMS component override**

```typescript
// Before — does NOT override Spartacus’ lazy-loaded default mapping
provideDefaultConfig(<CmsConfig>{
  cmsComponents: {
    ProductAddToCartComponent: {
      component: InterviewCustomAddToCartComponent,
    },
  },
})

// After — application config wins over library defaults
provideConfig(<CmsConfig>{
  cmsComponents: {
    ProductAddToCartComponent: {
      component: InterviewCustomAddToCartComponent,
    },
  },
})
```

Also ensure `InterviewCustomAddToCartComponent` is listed in `InterviewModule` `imports`.

### How it works

1. The PDP CMS slot type is `ProductAddToCartComponent`.
2. Spartacus’ cart feature (`AddToCartModule`) registers the default mapping with **`provideDefaultConfig`**, pointing to `cx-add-to-cart`.
3. Spartacus merges config in layers: **application `provideConfig` overrides `provideDefaultConfig`** from libraries.
4. When the page renders the slot, the storefront uses `InterviewCustomAddToCartComponent`, which shows **AGREGAR AL PEDIDO** and calls `activeCartFacade.addEntry(product.code, 1)` on click.

Using `provideDefaultConfig` in the interview module puts our mapping in the same layer as Spartacus’ defaults, so the lazy-loaded cart module still wins and the custom button never appears.

### How to verify

On the PDP you should see **AGREGAR AL PEDIDO** instead of the standard add-to-cart UI (quantity selector + default label). Clicking it should add the current product to the cart.

---

## Exercise 4 — Wishlist event in `window.dataLayer`

### Goal

When the configure-product button is clicked (wishlist exercise flow), push an entry to `window.dataLayer` like:

```javascript
{
  event: "WishlistAddedEvent",
  productCode: "300785814",
  productName: "Mock Product"
}
```

### Files changed

- `events/wishlist-added.event.ts` (event type definition — unchanged)
- `interview-custom-configure-product/interview-custom-configure-product.component.ts` (dispatches event on click)
- `interview-wishlist-event-listener.service.ts`
- `interview.module.ts` (constructor injects listener to start it at app bootstrap)

### What we changed

**1. Event dispatch (already in configure-product component)**

```typescript
addToCart(): void {
  const event = new WishlistAddedEvent();
  event.productCode = '300785814';
  event.productName = 'Mock Product';
  this.eventService.dispatch(event, WishlistAddedEvent);
}
```

**2. Listener — push the correct shape to `dataLayer`**

```typescript
// Before — wrong event name and missing productName; subscription could stop early
window.dataLayer.push({ event: 'wishlist_added', productCode: event.productCode });

// After
win.dataLayer.push({
  event: WishlistAddedEvent.type, // "WishlistAddedEvent"
  productCode: event.productCode,
  productName: event.productName,
});
```

**3. Listener lifecycle**

- Use `@Injectable({ providedIn: 'root' })` so the service lives for the whole app.
- Avoid `takeUntilDestroyed()` on a module-scoped provider (it could unsubscribe the listener too early).
- Use `WindowRef.isBrowser()` before touching `window.dataLayer` (SSR-safe).
- Keep `InterviewModule` constructor injection: `constructor(_wishlistListener: InterviewWishlistEventListener) {}` so the listener is created on startup.

### How it works

1. Clicking the configure button dispatches `WishlistAddedEvent` through Spartacus `EventService`.
2. `InterviewWishlistEventListener` subscribes with `eventService.get(WishlistAddedEvent)`.
3. On each event, it appends an object to `window.dataLayer` (Google Tag Manager / analytics convention).
4. The `event` field uses `WishlistAddedEvent.type` so the entry is identifiable in the console.

### How to verify

1. Open the PDP in the browser.
2. Open DevTools → Console.
3. Click the configure product button.
4. Run:

```javascript
window.dataLayer.filter((e) => e.event === 'WishlistAddedEvent')
```

You should see an object with `productCode: "300785814"` and `productName: "Mock Product"`.

---

## File map (interview folder)

```
my-spartacus-app/src/app/interview/
├── events/
│   └── wishlist-added.event.ts
├── interview-custom-add-to-cart/
├── interview-custom-configure-product/
├── interview-product-badge/
├── interview-wishlist-event-listener.service.ts
└── interview.module.ts          ← CMS mappings, i18n, outlet, listener bootstrap
```

---

## Quick reference — Spartacus concepts used

| Concept | Used in |
|---------|---------|
| `provideConfig` vs `provideDefaultConfig` | Ex 3 (CMS override priority) |
| `I18nConfig` + `cxTranslate` | Ex 1 |
| `ProductScope.PRICE` / `STOCK` | Ex 2 |
| `provideOutlet` | Ex 2 (badge placement) |
| `EventService` + `CxEvent` | Ex 4 |
| `CurrentProductService.getProduct(scopes)` | Ex 2, add-to-cart, configure-product |

---

## Branch note

If you work on branch `arrieta-exercise`, `node_modules` may be gitignored locally. Run `npm install` inside `my-spartacus-app` after clone before `npm run start`.
