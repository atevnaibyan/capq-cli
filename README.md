# capq-cli

A small TypeScript CLI for queuing caption jobs in a local JSON file. It can add image paths, list pending work, update a job status, and print a status summary.

```sh
node --experimental-strip-types src/cli.ts add img/ --store q.json
```

The default store is `q.json`, so `--store` can be omitted for local experiments.
Run `node --experimental-strip-types src/cli.ts --help` for commands.
