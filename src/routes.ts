/* The site's pages. The build renders each one to its own HTML file with its own title. */
export const routes = {
  '/': { title: 'Adithya Shankaran · Data Engineer', description: '' },
  '/floodgate': { title: 'Floodgate · Adithya Shankaran', description: 'Run a data pipeline simulation and decide what to do when data is bad or a job is stuck.' },
  '/activity': { title: 'AI activity · Adithya Shankaran', description: 'Daily activity of the AI coding tools Adithya Shankaran uses.' },
  '/case/stuck-jobs': { title: 'Stuck jobs that reported success · Adithya Shankaran', description: 'How time limits on 600+ DAGs made stuck batches fail and raise an alert.' },
} as const;

export type Route = keyof typeof routes;

export function toRoute(pathname: string): Route {
  const clean = pathname.replace(/\/(index\.html)?$/, '') || '/';
  return clean in routes ? (clean as Route) : '/';
}
