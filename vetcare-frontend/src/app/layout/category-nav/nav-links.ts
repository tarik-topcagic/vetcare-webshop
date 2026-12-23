import { computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Params,
  Router,
  UrlTree,
} from '@angular/router';
import { CATEGORIES } from '../../shared/data/categories';

export interface NavCategoryLink {
  label: string;
  slug: string;
  path: string;
  queryParams: Params | null;
}

export const NAV_CATEGORY_LINKS: NavCategoryLink[] = CATEGORIES.map((c) => ({
  label: c.label,
  slug: c.slug,
  path: c.slug === 'akcije' ? '/akcije' : '/proizvodi',
  queryParams: c.slug && c.slug !== 'akcije' ? { category: c.slug } : null,
}));

function activeCategorySlug(tree: UrlTree): string | null {
  const segments = tree.root.children['primary']?.segments.map((s) => s.path) ?? [];
  const category = tree.queryParams['category'];
  const slug = typeof category === 'string' ? category : '';
  if (segments.length === 1 && segments[0] === 'akcije') return 'akcije';
  if (segments[0] !== 'proizvodi') return null;
  if (segments.length === 1) return slug;
  if (segments.length === 2) return slug || null;
  return null;
}

export function createNavState() {
  const router = inject(Router);
  const url = signal(router.url);
  let scrollPending = false;

  router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
    if (event instanceof NavigationEnd) {
      url.set(event.urlAfterRedirects);
    }
    if (event instanceof NavigationEnd || event instanceof NavigationSkipped) {
      if (scrollPending) {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
      scrollPending = false;
    } else if (event instanceof NavigationCancel || event instanceof NavigationError) {
      scrollPending = false;
    }
  });

  return {
    activeSlug: computed(() => activeCategorySlug(router.parseUrl(url()))),
    onLinkClick(event: MouseEvent): void {
      if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        scrollPending = true;
      }
    },
  };
}
