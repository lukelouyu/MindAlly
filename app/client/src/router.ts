/*
 * A tiny hash router: "#/support" shows Find Support, "" shows Home, and so on.
 *
 * Why not React Router? We have a handful of screens and no nested routes, so a short hook
 * is enough. The phone's Back button still works because each screen is a real URL hash.
 * If the app grows (deep links with parameters, nested layouts), switch to React Router.
 */
import { useEffect, useState } from 'react';

// An old "#/points" link now opens Home. settings: the profile icon; register / sign-in: the optional account.
const ROUTES = ['home', 'support', 'practice', 'settings', 'register', 'sign-in', 'learn', 'about', 'solo'] as const;
/** Name of a screen; the part of the hash after `#/`. */
export type Route = (typeof ROUTES)[number];

function parse(hash: string): Route {
  const name = hash.replace(/^#\/?/, '');
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : 'home';
}

/** React hook: the current screen, updated when the hash changes (including the Back button). */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Shows another screen by changing the URL hash, so Back returns here. */
export function navigate(route: Route): void {
  window.location.hash = route === 'home' ? '' : `/${route}`;
}
