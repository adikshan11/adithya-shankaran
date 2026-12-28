import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import type { Route } from './routes';

export { routes } from './routes';

export function render(path: Route = '/') {
  return renderToString(
    <StrictMode>
      <App path={path} />
    </StrictMode>,
  );
}
