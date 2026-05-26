import { inject, Injectable } from '@angular/core';
import { EventService, WindowRef } from '@spartacus/core';
import { WishlistAddedEvent } from './events/wishlist-added.event';

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

@Injectable({ providedIn: 'root' })
export class InterviewWishlistEventListener {
  private readonly eventService = inject(EventService);
  private readonly windowRef = inject(WindowRef);

  constructor() {
    this.eventService.get(WishlistAddedEvent).subscribe((event) => {
      if (!this.windowRef.isBrowser()) {
        return;
      }

      const win = this.windowRef.nativeWindow as Window;
      win.dataLayer = win.dataLayer ?? [];
      win.dataLayer.push({
        event: WishlistAddedEvent.type,
        productCode: event.productCode,
        productName: event.productName,
      });
    });
  }
}
