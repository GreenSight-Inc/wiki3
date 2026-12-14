# The stack image of the end-to-end suite. It runs the backend of the working tree under Node.js 26,
# with the repository mounted read-only at /repo. See .claude/rules/e2e-harness.md.
#
# The full Debian image, not slim: it brings python3, make and g++, which a native package needs
# when `npm ci` builds it inside the package volume. The tag is exact, never latest or a bare major,
# and .node-version at the repository root holds the same version (dev/e2e/unit/compose.test.mjs).
FROM node:26.15.0-trixie

# Raise this number together with STACK_VERSION in dev/e2e/lib/stack.mjs whenever this file changes,
# so that a run refuses an image built from an older Dockerfile.
LABEL wiki3.e2e.stack-version=1

RUN DEBIAN_FRONTEND=noninteractive apt-get update && apt-get install -qy --no-install-recommends \
    tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /repo

# Root, over a read-only mount of the tree: the container cannot write into the working copy, and its
# only writable places are the package volume and the data volume.
ENTRYPOINT ["tini", "--"]
CMD ["node", "dev/e2e/stack/entry.mjs"]
