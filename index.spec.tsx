import {
  PureComponent,
  ReactNode,
  StrictMode,
  Suspense as ReactSuspense,
} from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route } from 'react-router';
import { lazyPage } from './index';

class Wrapper extends PureComponent<{ children: ReactNode }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error): { error?: Error } {
    return { error };
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div data-testid={'ErrorComponent'}>{this.state.error.message}</div>
      );
    }

    return (
      <ReactSuspense
        fallback={<div data-testid={'LoadingComponent'}>Loading...</div>}
      >
        {this.props.children}
      </ReactSuspense>
    );
  }
}

const ContentComponent = ({
  message = 'DefaultMessage',
}: {
  message?: string;
}) => <div data-testid={'ContentComponent'}>{message}</div>;

describe('lazyPage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('Should render the "ContentComponent" component with default message', async () => {
    const Component = lazyPage(() =>
      Promise.resolve({ default: ContentComponent }),
    );

    render(
      <Wrapper>
        <Component />
      </Wrapper>,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByTestId('LoadingComponent')).toBeInTheDocument();

    const contentComponent = await screen.findByTestId('ContentComponent');

    expect(contentComponent).toBeInTheDocument();
    expect(contentComponent.textContent).toEqual('DefaultMessage');
  });

  it('Should render the "ContentComponent" component with custom message', async () => {
    const Component = lazyPage(() =>
      Promise.resolve({
        default: ContentComponent,
        getInitialProps: async () => ({ props: { message: 'TestMessage' } }),
      }),
    );

    render(
      <Wrapper>
        <Component />
      </Wrapper>,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByTestId('LoadingComponent')).toBeInTheDocument();

    const contentComponent = await screen.findByTestId('ContentComponent');

    expect(contentComponent).toBeInTheDocument();
    expect(contentComponent.textContent).toEqual('TestMessage');
  });

  test('Should render the "ErrorComponent" component with Error message', async () => {
    const logError = console.error;
    jest.spyOn(console, 'error').mockImplementation((...args) => {
      if (
        !args.some((arg) =>
          /TestError|The above error occurred/.test(String(arg)),
        )
      ) {
        logError(...args);
      }
    });
    const Component = lazyPage(() =>
      Promise.resolve({
        default: ContentComponent,
        getInitialProps: () => {
          throw Error('TestError');
        },
      }),
    );

    render(
      <Wrapper>
        <Component />
      </Wrapper>,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByTestId('LoadingComponent')).toBeInTheDocument();

    const errorComponent = await screen.findByTestId('ErrorComponent');

    expect(errorComponent).toBeInTheDocument();
    expect(errorComponent.textContent).toEqual('TestError');
  });

  test('Should cause a redirect to the "/test" page', async () => {
    const Component = lazyPage(() =>
      Promise.resolve({
        default: ContentComponent,
        getInitialProps: async () => ({ redirect: '/test' }),
      }),
    );

    render(
      <Wrapper>
        <Route path={'/'} exact component={Component} />
        <Route
          path={'/test'}
          exact
          render={() => <ContentComponent message={'RedirectMessage'} />}
        />
      </Wrapper>,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByTestId('LoadingComponent')).toBeInTheDocument();

    const redirectComponent = await screen.findByTestId('ContentComponent');

    expect(redirectComponent).toBeInTheDocument();
    expect(redirectComponent.textContent).toEqual('RedirectMessage');
  });

  it('ignores a result that arrived after leaving the page', async () => {
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const Page = lazyPage<{ message: string }, { id: string }>(async () => ({
      default: ContentComponent,
      getInitialProps: async ({ params }) => {
        await pending;
        return { props: { message: params.id } };
      },
    }));
    const open = (path: string) =>
      render(
        <MemoryRouter initialEntries={[path]}>
          <Wrapper>
            <Route path="/:id" component={Page} />
          </Wrapper>
        </MemoryRouter>,
      );

    const first = open('/first');
    first.unmount();
    await act(async () => {
      finish();
    });
    open('/second');
    expect(await screen.findByTestId('ContentComponent')).toHaveTextContent(
      'second',
    );
  });

  it('reloads when only the query string changes', async () => {
    const Page = lazyPage(async () => ({
      default: ContentComponent,
      getInitialProps: async ({ search }) => ({ props: { message: search } }),
    }));
    render(
      <MemoryRouter initialEntries={['/todos?page=1']}>
        <Route
          render={({ history }) => (
            <button onClick={() => history.push('/todos?page=2')}>Next</button>
          )}
        />
        <Wrapper>
          <Page />
        </Wrapper>
      </MemoryRouter>,
    );
    expect(await screen.findByText('?page=1')).toBeInTheDocument();
    act(() => screen.getByText('Next').click());
    expect(await screen.findByText('?page=2')).toBeInTheDocument();
  });

  it('shares a pending load across renders without touching browser history', async () => {
    const replace = jest.spyOn(window.history, 'replaceState');
    const factory = jest.fn(async () => ({ default: ContentComponent }));
    const Page = lazyPage(factory);
    render(
      <StrictMode>
        <Wrapper>
          <Page />
          <Page />
        </Wrapper>
      </StrictMode>,
      { wrapper: MemoryRouter },
    );
    expect(await screen.findAllByText('DefaultMessage')).toHaveLength(2);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  it('separates route params for the same location', async () => {
    const Page = lazyPage(async () => ({
      default: ContentComponent,
      getInitialProps: async ({ params }) => ({
        props: { message: params.id },
      }),
    }));
    render(
      <MemoryRouter initialEntries={['/one/two']}>
        <Wrapper>
          <Route path="/:id" component={Page} />
          <Route path="/one/:id" component={Page} />
        </Wrapper>
      </MemoryRouter>,
    );
    expect(await screen.findByText('one')).toBeInTheDocument();
    expect(await screen.findByText('two')).toBeInTheDocument();
  });
});
