import { LocationDescriptor, Location, LocationState } from 'history';
import { ComponentType, createElement, lazy, memo } from 'react';
import { Redirect, useLocation, useParams } from 'react-router';

export type GetInitialPropsContext<
  Params extends Record<string, string>,
  State extends LocationState = LocationState,
> = Location<State> & {
  params: Params;
};

export type GetInitialPropsResult<Props> =
  | { props: Props }
  | { redirect: LocationDescriptor };

/** @deprecated Use GetInitialPropsContext. */
export type GetInitPropsContext<
  Params extends Record<string, string>,
  State extends LocationState = LocationState,
> = GetInitialPropsContext<Params, State>;

/** @deprecated Use GetInitialPropsResult. */
export type GetInitPropsResult<Props> = GetInitialPropsResult<Props>;

export type GetInitialProps<
  Props extends object,
  Params extends Record<string, string>,
> = <State>(
  ctx: GetInitialPropsContext<Params, State>,
) => Promise<GetInitialPropsResult<Props>>;

export type ILazyPage<
  Props extends object,
  Params extends Record<string, string>,
> = { default: ComponentType<Props> } & (Record<never, never> extends Props
  ? { getInitialProps?: GetInitialProps<Props, Params> }
  : { getInitialProps: GetInitialProps<Props, Params> });

export function lazyPage<
  Props extends object,
  Params extends Record<string, string>,
>(factory: () => Promise<ILazyPage<Props, Params>>): ComponentType {
  // Suspense can discard an uncommitted render and retry it from scratch.
  const pages = new WeakMap<Location, Map<string, ComponentType>>();

  return memo(function Page() {
    const params = useParams<Params>();
    const location = useLocation();
    let routes = pages.get(location);
    if (!routes) {
      routes = new Map();
      pages.set(location, routes);
    }

    const key = JSON.stringify(params);
    let RoutePage = routes.get(key);
    if (!RoutePage) {
      RoutePage = lazy(async () => {
        const { default: Component, getInitialProps } = await factory();
        const result = getInitialProps
          ? await getInitialProps({ ...location, params })
          : { props: {} as Props };

        return {
          default: () =>
            'redirect' in result
              ? createElement(Redirect, { to: result.redirect })
              : createElement(Component, result.props),
        };
      });
      routes.set(key, RoutePage);
    }
    return createElement(RoutePage);
  });
}
