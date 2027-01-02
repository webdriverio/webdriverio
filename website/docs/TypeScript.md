---
id: typescript
title: TypeScript Setup
description: "Write WebdriverIO tests in TypeScript with tsx, set up tsconfig.json and add type definitions for frameworks, services and custom commands."
---

You can write tests using [TypeScript](http://www.typescriptlang.org) to get auto-completion and type safety.

You will need [`tsx`](https://github.com/privatenumber/tsx) installed in `devDependencies`, via:

```bash npm2yarn
$ npm install tsx --save-dev
```

WebdriverIO will automatically detect if these dependencies are installed and will compile your config and tests for you. Ensure to have a `tsconfig.json` in the same directory as your WDIO config.

#### Custom TSConfig

If you need to set a different path for `tsconfig.json` please set the TSCONFIG_PATH environment variable with your desired path, or use wdio config's [tsConfigPath setting](/docs/configurationfile).

Alternatively, you can use the [environment variable](https://tsx.is/dev-api/node-cli#custom-tsconfig-json-path) for `tsx`.

#### Custom Export Conditions

If a package uses a custom condition in its `package.json` `exports` or `imports`, for example a monorepo that uses a `development` condition to load TypeScript source instead of built JavaScript, you need to enable that condition in Node.js when starting WebdriverIO. Setting `compilerOptions.customConditions` in your `tsconfig.json` is not enough: it only configures TypeScript's type resolution and [`tsx` does not pick it up](https://github.com/privatenumber/tsx/issues/574) at runtime.

Pass the condition through `NODE_OPTIONS` instead:

```bash
NODE_OPTIONS="--conditions=development" npx wdio run ./wdio.conf.ts
```

On Windows, set the variable with `$env:NODE_OPTIONS = "--conditions=development"` in PowerShell before running the command, or use a tool like [`cross-env`](https://www.npmjs.com/package/cross-env). To enable more than one condition, repeat the flag, e.g. `--conditions=development --conditions=custom`. If you already set `NODE_OPTIONS`, append the flag to the existing value instead of replacing it.

Setting the variable in the environment applies the condition to the `wdio.conf.ts` file, everything it imports, and all worker processes. If only your test files need the condition and you use Mocha, Jasmine or Cucumber, you can set it through `runnerEnv` in your config instead:

```ts title="wdio.conf.ts"
export const config: WebdriverIO.Config = {
    // ...
    runnerEnv: {
        NODE_OPTIONS: '--conditions=development'
    }
}
```

Note that `runnerEnv` only affects worker processes. It has no effect on the config file or its imports, since WebdriverIO has to load the config before it can read `runnerEnv`. It also doesn't work with the [Vitest framework](vitest-framework): Vitest starts its own workers and only receives `runnerEnv` after they are running, which is too late for Node.js to apply the flag. In both cases set `NODE_OPTIONS` when starting `wdio` as shown above.

See the Node.js documentation on [resolving user conditions](https://nodejs.org/api/packages.html#resolving-user-conditions) for how conditions select package exports.

#### Type Checking

Note that `tsx` does not support type-checking - if you wish to check your types then you will need to do this in a separate step with `tsc`.

## Framework Setup

Your `tsconfig.json` needs the following:

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": ["node", "@wdio/globals/types"]
    }
}
```

Please avoid importing `webdriverio` or `@wdio/sync` explicitly.
`WebdriverIO` and `WebDriver` types are accessible from anywhere once added to `types` in `tsconfig.json`. If you use additional WebdriverIO services, plugins or the `devtools` automation package, please also add them to the `types` list as many provide additional typings.

## Framework Types

Depending on the framework you use, you will need to add the types for that framework to your `tsconfig.json` types property, as well as install its type definitions. This is especially important if you want to have type support for the built-in assertion library [`expect-webdriverio`](https://www.npmjs.com/package/expect-webdriverio).

For instance, if you decide to use the Mocha framework, you need to install `@types/mocha` and add it like this to have all types globally available:

<Tabs
  defaultValue="mocha"
  values={[
    {label: 'Mocha', value: 'mocha'},
    {label: 'Jasmine', value: 'jasmine'},
    {label: 'Cucumber', value: 'cucumber'},
    {label: 'Vitest', value: 'vitest'},
  ]
}>
<TabItem value="mocha">

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": ["node", "@wdio/globals/types", "@wdio/mocha-framework"]
    }
}
```

</TabItem>
<TabItem value="jasmine">

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": ["node", "jasmine", "@wdio/globals/types", "@wdio/jasmine-framework"]
    }
}
```

`jasmine` loads `@types/jasmine`, which gives `jasmine`, `spyOn` and `expectAsync`. With `@wdio/jasmine-framework`, the global `expect` returns `void` for Jasmine sync matchers and a `Promise` for WebdriverIO matchers and Jasmine async matchers. `expectAsync` also has the WebdriverIO matchers. The `expect` export of `expect-webdriverio` keeps its Jest matchers.

</TabItem>
<TabItem value="cucumber">

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": ["node", "@wdio/globals/types", "@wdio/cucumber-framework"]
    }
}
```

</TabItem>
<TabItem value="vitest">

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": ["node", "@wdio/globals/types", "@wdio/vitest-framework"]
    }
}
```

</TabItem>
</Tabs>

## Services

If you use services that add commands to the browser scope you also need to include these into your `tsconfig.json`. For example if you use the `@wdio/lighthouse-service` ensure that you add it to the `types` as well, e.g.:

```json title="tsconfig.json"
{
    "compilerOptions": {
        "types": [
            "node",
            "@wdio/globals/types",
            "@wdio/mocha-framework",
            "@wdio/lighthouse-service"
        ]
    }
}
```

Adding services and reporters to your TypeScript config also strengthen the type safety of your WebdriverIO config file.

## Type Definitions

When running WebdriverIO commands all properties are usually typed so that you don't have to deal with importing additional types. However there are cases where you want to define variables upfront. To ensure that these are type safe you can use all types defined in the [`@wdio/types`](https://www.npmjs.com/package/@wdio/types) package. For example if you like to define the remote option for `webdriverio` you can do:

```ts
import type { Options } from '@wdio/types'

// Here is an example where you might want to import the types directly
const remoteConfig: Options.WebdriverIO = {
    hostname: 'http://localhost',
    port: '4444' // Error: Type 'string' is not assignable to type 'number'.ts(2322)
    capabilities: {
        browserName: 'chrome'
    }
}

// For other cases, you can use the `WebdriverIO` namespace
export const config: WebdriverIO.Config = {
  ...remoteConfig
  // Other configs options
}
```

## Tips and Hints

### Compile & Lint

To be entirely safe, you may consider following the best practices: compile your code with TypeScript compiler (run `tsc` or `npx tsc`) and have [eslint](https://www.npmjs.com/package/@typescript-eslint/eslint-plugin) running on [pre-commit hook](https://github.com/typicode/husky).
