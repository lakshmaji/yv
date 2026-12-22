// Languages, runtimes and frameworks: what a container is built with. Put
// one on the board to say "this service is Go", or use its id as an
// element's catalogId so the box carries the language's logo.
import type { CatalogEntry, Provider } from './types';

const e = (x: Omit<CatalogEntry, 'provider' | 'defaults'>): CatalogEntry => ({ provider: 'tech', defaults: [], ...x });

export const tech: Provider = {
  id: 'tech',
  label: 'Tech stack',
  entries: [
    e({ id: 'tech.go', category: 'Languages', label: 'Go', badge: 'GO', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A service written in Go (Golang).' }),
    e({ id: 'tech.html', category: 'Languages', label: 'HTML', badge: 'HTML', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'Pages and markup served to a browser.' }),
    e({ id: 'tech.css', category: 'Languages', label: 'CSS', badge: 'CSS', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'Stylesheets for a web front end.' }),
    e({ id: 'tech.javascript', category: 'Languages', label: 'JavaScript', badge: 'JS', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'Code in JavaScript.' }),
    e({ id: 'tech.typescript', category: 'Languages', label: 'TypeScript', badge: 'TS', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'Code in TypeScript.' }),
    e({ id: 'tech.python', category: 'Languages', label: 'Python', badge: 'PY', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A service or script in Python.' }),
    e({ id: 'tech.java', category: 'Languages', label: 'Java', badge: 'JAVA', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A service on the JVM, in Java.' }),
    e({ id: 'tech.kotlin', category: 'Languages', label: 'Kotlin', badge: 'KT', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A JVM or Android app in Kotlin.' }),
    e({ id: 'tech.swift', category: 'Languages', label: 'Swift', badge: 'SWFT', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'An Apple-platform app or service in Swift.' }),
    e({ id: 'tech.csharp', category: 'Languages', label: 'C#', badge: 'C#', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A .NET app or service in C#.' }),
    e({ id: 'tech.c', category: 'Languages', label: 'C', badge: 'C', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A program in C.' }),
    e({ id: 'tech.cpp', category: 'Languages', label: 'C++', badge: 'C++', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A program in C++.' }),
    e({ id: 'tech.rust', category: 'Languages', label: 'Rust', badge: 'RS', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A service or tool in Rust.' }),
    e({ id: 'tech.ruby', category: 'Languages', label: 'Ruby', badge: 'RB', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A service or script in Ruby.' }),
    e({ id: 'tech.php', category: 'Languages', label: 'PHP', badge: 'PHP', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A web app in PHP.' }),
    e({ id: 'tech.dart', category: 'Languages', label: 'Dart', badge: 'DART', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'An app in Dart.' }),
    e({ id: 'tech.scala', category: 'Languages', label: 'Scala', badge: 'SCLA', kind: 'service', level: 'container', protocols: ['grpc', 'http'], latencyMs: 5, description: 'A JVM service in Scala.' }),
    e({ id: 'tech.elixir', category: 'Languages', label: 'Elixir', badge: 'EX', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A BEAM service in Elixir.' }),
    e({ id: 'tech.nodejs', category: 'Runtimes & frameworks', label: 'Node.js', badge: 'NODE', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A JavaScript runtime for servers.' }),
    e({ id: 'tech.deno', category: 'Runtimes & frameworks', label: 'Deno', badge: 'DENO', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A TypeScript and JavaScript runtime.' }),
    e({ id: 'tech.bun', category: 'Runtimes & frameworks', label: 'Bun', badge: 'BUN', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A fast JavaScript runtime and toolkit.' }),
    e({ id: 'tech.dotnet', category: 'Runtimes & frameworks', label: '.NET', badge: '.NET', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'The .NET runtime and its web stack.' }),
    e({ id: 'tech.react', category: 'Front end', label: 'React', badge: 'RCT', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A web front end built with React.' }),
    e({ id: 'tech.vue', category: 'Front end', label: 'Vue', badge: 'VUE', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A web front end built with Vue.' }),
    e({ id: 'tech.angular', category: 'Front end', label: 'Angular', badge: 'NG', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A web front end built with Angular.' }),
    e({ id: 'tech.svelte', category: 'Front end', label: 'Svelte', badge: 'SVLT', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A web front end built with Svelte.' }),
    e({ id: 'tech.solid', category: 'Front end', label: 'Solid', badge: 'SLD', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A web front end built with SolidJS.' }),
    e({ id: 'tech.nextjs', category: 'Front end', label: 'Next.js', badge: 'NEXT', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A React app rendered on the server with Next.js.' }),
    e({ id: 'tech.django', category: 'Runtimes & frameworks', label: 'Django', badge: 'DJ', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A Python web app on Django.' }),
    e({ id: 'tech.flask', category: 'Runtimes & frameworks', label: 'Flask', badge: 'FLSK', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A Python web app on Flask.' }),
    e({ id: 'tech.fastapi', category: 'Runtimes & frameworks', label: 'FastAPI', badge: 'FAPI', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A Python API on FastAPI.' }),
    e({ id: 'tech.spring', category: 'Runtimes & frameworks', label: 'Spring', badge: 'SPRG', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A Java service on Spring.' }),
    e({ id: 'tech.laravel', category: 'Runtimes & frameworks', label: 'Laravel', badge: 'LRVL', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A PHP web app on Laravel.' }),
    e({ id: 'tech.express', category: 'Runtimes & frameworks', label: 'Express', badge: 'EXP', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A Node.js API on Express.' }),
    e({ id: 'tech.nestjs', category: 'Runtimes & frameworks', label: 'NestJS', badge: 'NEST', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A Node.js service on NestJS.' }),
    e({ id: 'tech.flutter', category: 'Mobile', label: 'Flutter', badge: 'FLTR', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A mobile or desktop app in Flutter.' }),
    e({ id: 'tech.graphql', category: 'Runtimes & frameworks', label: 'GraphQL', badge: 'GQL', kind: 'service', level: 'container', protocols: ['http'], latencyMs: 5, description: 'A GraphQL API.' }),
    e({ id: 'tech.mysql', category: 'Databases', label: 'MySQL', badge: 'MY', kind: 'db', level: 'container', protocols: ['sql'], latencyMs: 12, description: 'Relational database.' }),
    e({ id: 'tech.mongodb', category: 'Databases', label: 'MongoDB', badge: 'MDB', kind: 'db', level: 'container', protocols: ['mongodb'], latencyMs: 10, description: 'Document database.' }),
    e({ id: 'tech.sqlite', category: 'Databases', label: 'SQLite', badge: 'SQLT', kind: 'db', level: 'container', protocols: ['sql'], latencyMs: 2, description: 'An embedded database in a file.' }),
  ],
};
