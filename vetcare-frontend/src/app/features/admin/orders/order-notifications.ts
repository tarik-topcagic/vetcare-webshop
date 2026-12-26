import { Provider, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { ADMIN_NOTIFICATION_FEATURES, AdminNotificationFeature } from '../core/admin-notifications';
import { newOrdersArrivedText, newOrdersCountLabel } from '../core/order-labels';

const ORDERS_LIST_PATH = '/admin/narudzbe';
const NEW_ORDERS_TOAST_ID = 'admin-new-orders';

export function provideOrderNotifications(): Provider {
  return {
    provide: ADMIN_NOTIFICATION_FEATURES,
    multi: true,
    useFactory: (): AdminNotificationFeature => {
      const router = inject(Router);
      const toastService = inject(ToastService);

      return {
        key: 'newOrders',
        describe: newOrdersCountLabel,
        announce: (added) => {
          const onList = router.url.split('?')[0] === ORDERS_LIST_PATH;
          toastService.info(newOrdersArrivedText(added), {
            id: NEW_ORDERS_TOAST_ID,
            title: added === 1 ? 'Nova narudžba' : 'Nove narudžbe',
            duration: 8000,
            action: onList ? undefined : { label: 'Otvori narudžbe', routerLink: ORDERS_LIST_PATH },
          });
        },
      };
    },
  };
}
