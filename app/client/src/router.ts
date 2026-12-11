/*
 * A tiny hash router: "#/support" shows Find Support, "" shows Home, and so on.
 *
 * Why not React Router? We have a handful of screens and no nested routes, so a short hook
 * is enough. The phone's Back button still works because each screen is a real URL hash.
 * If the app grows (deep links with parameters, nested layouts), switch to React Router.
 */
import { useEffect, useState } from 'react';

const ROUTES = ['home', 'support', 'practice'] as const; // an old "#/points" link now opens Home
export type Route = (typeof ROUTES)[number];

function parse(hash: string): Route {
  const name = hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : 'home';
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function navigate(route: Route): void {
  window.location.hash = route === 'home' ? '' : `/${route}`;
}
