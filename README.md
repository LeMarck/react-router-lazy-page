# React Router Lazy Page

![GitHub Action Status](https://github.com/LeMarck/react-router-lazy-page/actions/workflows/test.yaml/badge.svg)
[![Coverage Status](https://coveralls.io/repos/github/LeMarck/react-router-lazy-page/badge.svg?branch=master)](https://coveralls.io/github/LeMarck/react-router-lazy-page?branch=master)

`lazyPage` загружает компонент страницы и данные для него в [React Router 5](https://v5.reactrouter.com/web/guides/quick-start). Пока идёт загрузка, [React](https://react.dev/) показывает индикатор, заданный в `Suspense`.

## Альтернативы

Я использовал `lazyPage` в проекте, который запустил в 2021 году. Не знаю, используется ли это решение там сейчас. Если вы выбираете способ загрузки данных для нового проекта, обратите внимание на следующие инструменты:

- [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview)
- [SWR](https://swr.vercel.app)
- [React Router](https://reactrouter.com/start/framework/data-loading) — начиная с версии 6.4 данные можно загружать через `loader` в режиме Data Router.

## Предпосылки

Я хотел вынести загрузку данных из компонента страницы, чтобы не приходилось проверять состояние каждого запроса отдельно. Например, так выглядит страница, которая загружает профиль и список задач:

```tsx
const Page = () => {
  const { profile, isLoadingProfile } = useProfile();
  const { todoList, isLoadingToDoList } = useToDoList();

  if (isLoadingProfile) {
    return <div>Loading...</div>;
  }

  if (isLoadingToDoList) {
    return <div>Loading...</div>;
  }

  return (
    <div>
      <div>{profile.name}</div>
      <ul>
        {todoList.map((todo) => (
          <li key={todo.id}>{todo.title}</li>
        ))}
      </ul>
    </div>
  );
};
```

Когда я работал над проектом, в [React Router](https://reactrouter.com/start/data/data-loading) ещё не было `loader`, а о [SWR](https://swr.vercel.app) и [React Query](https://tanstack.com/query/latest/docs/framework/react/overview) я не знал. Мне понравилось, как в [Next.js](https://nextjs.org/docs/pages/api-reference/functions/get-initial-props) можно было загружать данные через `getInitialProps`, и я решил применить тот же подход.

## Пример использования

Модуль страницы экспортирует компонент по умолчанию и функцию `getInitialProps`. `lazyPage` вызывает эту функцию и передаёт данные из `props` компоненту. Если у компонента нет обязательных пропсов, `getInitialProps` можно опустить.

```tsx
// pages/TodoList.tsx
type Props = {
  profile: { name: string };
  todoList: { id: string; title: string }[];
};

const TodoList = ({ profile, todoList }: Props) => (
  <div>
    <div>{profile.name}</div>
    <ul>
      {todoList.map((todo) => (
        <li key={todo.id}>{todo.title}</li>
      ))}
    </ul>
  </div>
);

export async function getInitialProps() {
  const [profileResponse, todoListResponse] = await Promise.all([
    fetch('/api/profile'),
    fetch('/api/todolist'),
  ]);

  return {
    props: {
      profile: await profileResponse.json(),
      todoList: await todoListResponse.json(),
    },
  };
}

export default TodoList;
```

Подключите страницу внутри роутера. Один `Suspense` покажет индикатор на время загрузки и модуля, и данных:

```tsx
// pages/index.tsx
import { Suspense } from 'react';
import { Route } from 'react-router';
import { lazyPage } from 'react-router-lazy-page';

const TodoList = lazyPage(() => import('./TodoList'));

export const App = () => (
  <Suspense fallback={<div>Loading...</div>}>
    <Route path="/todos" component={TodoList} />
  </Suspense>
);
```

## Как работает загрузка

`getInitialProps` получает поля `location` и параметры маршрута `params`. Функция возвращает `{ props }` для отображения страницы или `{ redirect: '/login' }` для перенаправления.

Объявляйте результат `lazyPage` вне компонента, как в примере выше. Для одного объекта `location` и одинаковых `params` повторные рендеры используют одну и ту же загрузку. Новый объект `location` запускает загрузку заново, даже если путь остался прежним.

Ошибки загрузки модуля и данных обрабатывает ближайший `Error Boundary`. Чтобы повторить неудачную загрузку, перейдите на страницу с новым `location` и сбросьте состояние `Error Boundary`.

## License

[**MIT License**](LICENSE)
