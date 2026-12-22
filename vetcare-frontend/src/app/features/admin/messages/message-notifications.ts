import { Provider, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ToastService } from '../../../shared/components/toast/toast.service';
import { ADMIN_NOTIFICATION_FEATURES, AdminNotificationFeature } from '../core/admin-notifications';
import { newMessagesText, unreadCountLabel } from '../core/message-labels';

const MESSAGES_LIST_PATH = '/admin/poruke';
const NEW_MESSAGES_TOAST_ID = 'admin-new-messages';

export function provideMessageNotifications(): Provider {
  return {
    provide: ADMIN_NOTIFICATION_FEATURES,
    multi: true,
    useFactory: (): AdminNotificationFeature => {
      const router = inject(Router);
      const toastService = inject(ToastService);

      return {
        key: 'unreadMessages',
        describe: unreadCountLabel,
        announce: (added) => {
          const onList = router.url.split('?')[0] === MESSAGES_LIST_PATH;
          toastService.info(newMessagesText(added), {
            id: NEW_MESSAGES_TOAST_ID,
            title: added === 1 ? 'Nova poruka' : 'Nove poruke',
            duration: 8000,
            action: onList ? undefined : { label: 'Otvori poruke', routerLink: MESSAGES_LIST_PATH },
          });
        },
      };
    },
  };
}
