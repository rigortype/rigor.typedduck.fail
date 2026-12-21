import { defineRouteMiddleware } from '@astrojs/starlight/route-data';

type SidebarEntry = {
  type: 'link' | 'group';
  label: string;
  entries?: SidebarEntry[];
};

/**
 * Strip inline-code backticks from sidebar and pagination labels so raw
 * markdown delimiters do not appear in navigation chrome, while keeping page
 * headings (`<h1>` / `<title>`) intact.
 */
function stripBackticks(entries: SidebarEntry[]) {
  for (const entry of entries) {
    entry.label = entry.label.replaceAll('`', '');
    if (entry.type === 'group' && entry.entries) {
      stripBackticks(entry.entries);
    }
  }
}

export const onRequest = defineRouteMiddleware((context) => {
  const { starlightRoute } = context.locals;
  stripBackticks(starlightRoute.sidebar);
  if (starlightRoute.pagination.prev) {
    starlightRoute.pagination.prev.label = starlightRoute.pagination.prev.label.replaceAll('`', '');
  }
  if (starlightRoute.pagination.next) {
    starlightRoute.pagination.next.label = starlightRoute.pagination.next.label.replaceAll('`', '');
  }
});
