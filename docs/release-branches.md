# Production release branch

The single production branch is `v0-rebuild`. It contains the complete HEGEVA
UI and API history. Feature branches must target this branch.

UI and API are released only through the staged manual `release.yml` workflow
on `v0-rebuild` (`remote-state`, `migrate`, `deploy-api`, `deploy-ui`, `smoke`
or `full`). The `production` environment protection only allows `v0-rebuild`,
so a release run from another branch waits for approval and then fails.

The `HEGEVA V0 UI Auto Deploy` workflow is manual-only (`workflow_dispatch`).
It shares the `hegeva-cloudflare-release` concurrency group with `release.yml`,
so a manual UI deploy and a staged release never run at the same time.

The `main` branch keeps the merged history through pull requests from
`v0-rebuild`. It is not a deployment branch: no workflow deploys production
from `main`. No other branch may deploy to the production UI or API Workers.
