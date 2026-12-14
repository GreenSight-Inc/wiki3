// The user-run commands of the first setup (design.md D15 of change 17), as text the suite prints.
//
// The suite never runs these. An agent session cannot read the Docker keychain, so every image pull and
// every image build is a user step. The runner names the matching command when an image is missing.

const COMPOSE = 'docker compose -p wiki3-e2e -f dev/e2e/compose.yml'

export const USER_STEPS = {
  'node:26.15.0-trixie': 'docker pull node:26.15.0-trixie',
  'postgres:18.7': 'docker pull postgres:18.7',
  'axllent/mailpit:v1.34.1': 'docker pull axllent/mailpit:v1.34.1',
  'wiki3-e2e/node:26.15.0': `${COMPOSE} --profile source build wiki`,
  'wiki3-e2e/wiki-release:local': `${COMPOSE} --profile release build wiki-release`
}

/** The commands that bring a missing image, in the order the user runs them. */
export function stepsFor(image) {
  if (image === 'wiki3-e2e/node:26.15.0') {
    return [USER_STEPS['node:26.15.0-trixie'], USER_STEPS[image]]
  }
  return [USER_STEPS[image] ?? `docker pull ${image}`]
}

export const LAPTOP_START = 'cd ../greensight-wiki && docker compose -f docker/compose.yml up -d'
