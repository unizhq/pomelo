# UniZ

UniZ is the exam-cell, attendance, and campus admin platform for RGUKT Ongole. Students and faculty sign in at [uniz.rguktong.in](https://uniz.rguktong.in).

The repository is `pomelo`. Live docs: [api-uniz.rguktong.in/docs](https://api-uniz.rguktong.in/docs).

## Run

Local setup does not need production passwords or VPS access. You need Git and Docker with Compose. Hot reload and tests also need Node.js 20 (see `.nvmrc`) with its bundled npm 10; npm 11 rejects the current lockfile in `npm ci`.

The env example files hold placeholders and local-only defaults. Never use them on a reachable server.

```bash
git clone https://github.com/unizhq/pomelo.git
cd pomelo
cp .env.example .env
make up && make seed
```

The portal is on port 8080 unless `WEB_PORT` is set. Local seed accounts are listed in [docs/local/LOCAL_SETUP.md](docs/local/LOCAL_SETUP.md).

Hot reload:

```bash
cp secrets.env.example secrets.env
npm run setup:local
npm run seed:local
npm run dev:all
```

Full guide: [docs/local/LOCAL_SETUP.md](docs/local/LOCAL_SETUP.md).

## Test

The same checks CI runs on pull requests:

```bash
npm ci --ignore-scripts
npm run format:check
npm run lint
npm run lint:hex -w uniz-landing && npm run lint:hex -w uniz
npm rebuild lightningcss
npm run build:shared
npm run typecheck
npm test
npm run ci:build
npm run build -w uniz
```

`ci:build` and the portal build can rewrite tracked files (`package.json`, `package-lock.json`, `sitemap.xml`). Check `git status` before committing.

## Layout

```
apps/       portal, services, and docs
packages/   shared packages
docker/     local Compose
infra/      deployment
docs/       setup, ops, and guides
```

Canonical layout: [STRUCTURE.md](STRUCTURE.md). Operations: [docs/ops/INDEX.md](docs/ops/INDEX.md).

## License

[MIT](LICENSE)
