// Some browsers download text/markdown. Give readers the same source as
// inline UTF-8 text and keep the .md endpoint available to API clients.
import { GET as markdown, getStaticPaths } from '../raw/[...path].md';

export { getStaticPaths };

export const GET: typeof markdown = async context => {
  const response = await markdown(context);
  response.headers.set('Content-Type', 'text/plain; charset=utf-8');
  response.headers.set('Content-Disposition', 'inline');
  return response;
};
