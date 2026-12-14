# e2e-test-stack Specification

## Purpose

Gives the suite a disposable wiki that runs the code of the working tree under Node.js 26, with its own database and mail catcher. Nothing is installed on the host, and the stack never meets the dev instance or another project.

## Requirements

### Requirement: Stack with its own project name

The stack SHALL run under the Compose project name `wiki3-e2e`. It SHALL set no fixed container name. No container, network, or volume of another project SHALL be started, stopped, or removed by the suite.

#### Scenario: Other stacks run on the laptop

- **WHEN** the dev database `wiki3-db`, the Supabase containers, and the stack of `greensight-wiki` run, and an agent starts and stops the test stack
- **THEN** every container of the other projects keeps running with its data

### Requirement: Services of the source profile

The default profile `source` SHALL start four services. `wiki` SHALL run the backend of the working tree. `db` SHALL be a scratch PostgreSQL 18.7. `mail` SHALL be Mailpit. `silent` SHALL hold the silent server and the closed port.

#### Scenario: Agent starts the stack

- **WHEN** an agent starts the stack with every image present
- **THEN** the four services report healthy and the wiki answers its bootstrap route on port 3010

### Requirement: Wiki runs the working tree under Node.js 26

The `wiki` service SHALL run Node.js 26.15.0 from its image. It SHALL mount the repository read-only, so it runs the code of the working tree. Its backend packages SHALL live in a named volume with Linux builds, not in the host folder.

#### Scenario: Laptop with Node.js 24

- **WHEN** the host has Node.js 24.19 and an agent starts the stack
- **THEN** the backend log names Node.js 26.15.0

#### Scenario: Edit in the working tree

- **WHEN** a developer edits a backend file and restarts the stack
- **THEN** the wiki runs the edited code with no image rebuild

#### Scenario: The wiki cannot change the tree

- **WHEN** the wiki in the stack runs
- **THEN** it writes no file into the working tree

### Requirement: Stale package volume

The `wiki` service SHALL compare the backend lock file with a stamp in its package volume at each start. A missing or different stamp SHALL make it run a clean install into the volume before the backend starts.

#### Scenario: Lock file changed

- **WHEN** `backend/package-lock.json` changed since the last start and an agent starts the stack
- **THEN** the service installs the packages again and writes a new stamp before the backend boots

#### Scenario: Lock file unchanged

- **WHEN** the lock file matches the stamp
- **THEN** the service skips the install and boots at once

### Requirement: Frontend and blocks builds come from the host

The stack SHALL serve the frontend build and the compiled blocks that the host builds with the existing build commands. A missing build SHALL make the run stop before the start, with the build command named.

#### Scenario: Frontend build is missing

- **WHEN** an agent starts a run and the frontend build output is missing
- **THEN** the run stops with an advisory message that names `cd frontend && npm run build`

### Requirement: Loopback ports only

The stack SHALL publish the wiki on `127.0.0.1:3010` and the Mailpit HTTP API on `127.0.0.1:8125`. It SHALL publish no database port and no SMTP port. A check that needs SQL SHALL run it inside the `db` service.

#### Scenario: Developer lists the published ports

- **WHEN** a developer lists the ports of the running stack
- **THEN** only `127.0.0.1:3010` and `127.0.0.1:8125` appear

### Requirement: Pinned images

Every image of the stack SHALL carry an exact version tag and never `latest` or a bare major version. The stack SHALL never pull an image by itself.

#### Scenario: An image is missing

- **WHEN** the Mailpit image or the stack image is not on the machine and an agent starts a run
- **THEN** the run reports advisory and names the user-run pull or build command
- **AND** no pull starts

### Requirement: Pulls and builds are user-run

An image pull and an image build SHALL be user-run steps. Once the images exist, an agent SHALL start and stop the stack itself.

#### Scenario: First setup on the laptop

- **WHEN** the user has run the pulls and the build of the first setup
- **THEN** an agent starts, checks, and stops the stack with no further user step

### Requirement: Scratch state dies with the stack

The teardown SHALL remove the containers, the network, the database, the mail, and the wiki data of the stack. It SHALL keep only the backend package volume, which holds no wiki data.

#### Scenario: Two runs in a row

- **WHEN** an agent runs the suite twice
- **THEN** the second run starts on an empty database and an empty mailbox

### Requirement: Release profile

The optional profile `release` SHALL replace `wiki` with the production image built from the upstream production Dockerfile. It SHALL use the same database, Mailpit, silent service, ports, and check files. It SHALL be off by default.

#### Scenario: Check before a release tag

- **WHEN** the user built the release image and an agent runs the suite with the release profile
- **THEN** the same check files run against the production image on port 3010

#### Scenario: Default run

- **WHEN** an agent runs the suite with no profile named
- **THEN** the source profile runs and the release image is not used

### Requirement: No secret in the stack files

No tracked stack file SHALL hold a password, a token, or a private key. The scratch database SHALL accept its own network without a password, because it publishes no port.

#### Scenario: Reviewer reads the Compose file

- **WHEN** a reviewer reads the Compose file and the stack configuration
- **THEN** neither holds a password value
