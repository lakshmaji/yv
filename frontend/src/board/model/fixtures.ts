// A small nested board shared by the model tests.
//
//   web (context)            shop (context)                         idp (context)
//                             ├─ api (container)
//                             │   ├─ ctrl (component)
//                             │   └─ repo (component)
//                             └─ db (container)
import type { Board } from '../../types';

export function fixtureBoard(): Board {
  return {
    id: 'b', name: 'Fixture', version: 1,
    elements: [
      { id: 'web', level: 'context', name: 'Web' },
      { id: 'shop', level: 'context', name: 'Shop' },
      { id: 'api', parentId: 'shop', level: 'container', name: 'API' },
      { id: 'ctrl', parentId: 'api', level: 'component', name: 'Controller' },
      { id: 'repo', parentId: 'api', level: 'component', name: 'Repository' },
      { id: 'db', parentId: 'shop', level: 'container', name: 'DB' },
      { id: 'idp', level: 'context', name: 'IdP' },
    ],
    relations: [
      { id: 'r-web-ctrl', from: 'web', to: 'ctrl', protocol: 'http', label: 'calls' },
      { id: 'r-ctrl-repo', from: 'ctrl', to: 'repo', protocol: 'call' },
      { id: 'r-repo-db', from: 'repo', to: 'db', protocol: 'sql' },
      { id: 'r-ctrl-idp', from: 'ctrl', to: 'idp', protocol: 'http' },
      { id: 'r-api-db', from: 'api', to: 'db', protocol: 'sql', mode: 'async' },
    ],
    workflows: [{ id: 'w', name: 'W', entry: 'web', request: {} }],
  };
}
