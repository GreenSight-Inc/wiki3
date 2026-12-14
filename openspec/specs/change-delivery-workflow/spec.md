# change-delivery-workflow Specification

## Purpose

Defines how an OpenSpec change of this fork moves from tasks to archive. It covers the shape of a task list and which unticked tasks block an archive. It also covers the local checks that gate a change and how instance tests run.

## Requirements

### Requirement: User steps form the last group

The task list of a change SHALL end with a group headed "User steps". Every task with the marker `user-run:` SHALL sit in that group, and the group SHALL hold nothing else. The two exceptions are the gate of a conditional change and a user prerequisite.

#### Scenario: Spec creator writes a change with a push

- **WHEN** the spec creator writes the tasks of a change that ends with a push
- **THEN** the push task sits in the last group "User steps" with the marker `user-run:`
- **AND** no agent task follows it

### Requirement: User prerequisites come before the tasks that need them

A user step that a later agent task needs SHALL sit in its own group headed "User prerequisites". That group SHALL come directly before the first group that needs it. The go or no-go gate of a conditional change SHALL stay the first task.

#### Scenario: Image build before the first stack run

- **WHEN** a change writes a Dockerfile and later tasks run the stack built from it
- **THEN** the build task sits in a group "User prerequisites" between the two

#### Scenario: Conditional change

- **WHEN** a change depends on a user decision
- **THEN** its first task is the `user-run:` gate and its last group holds the other user steps

### Requirement: No task for a review or a commit

A task list SHALL hold no task for a review of the diff or for a commit. The user commits outside the task list, as the root project instructions say.

#### Scenario: Spec creator writes a hand-off

- **WHEN** the spec creator writes the end of a task list
- **THEN** the list holds no task such as "The user reviews the diff and commits it"

### Requirement: Archive rule for unticked tasks

The finalizer SHALL refuse to archive a change with an unticked task outside the group "User steps". An unticked task inside that group SHALL not block the archive. The finalizer SHALL name each such task in the archive summary as left to the user.

#### Scenario: Only the push is unticked

- **WHEN** every agent task of a change is ticked and the push in "User steps" is unticked
- **THEN** the finalizer verifies, syncs, and archives the change
- **AND** the archive summary names the push as left to the user

#### Scenario: An agent task is unticked

- **WHEN** a change has an unticked task in a group other than "User steps"
- **THEN** the finalizer reports the change as not finished and does not archive it

### Requirement: Delivery workflow leaves user steps alone

The delivery workflow and the feature builder SHALL neither run nor tick a user-run task. An unticked task in a group "User prerequisites" SHALL stop them, with its commands handed to the user. They SHALL report a change as built once the only unticked tasks sit in the group "User steps".

#### Scenario: Workflow meets an unticked prerequisite

- **WHEN** the next group of a change is "User prerequisites" with an unticked task
- **THEN** the workflow stops with the status needs-input and names the user-run commands

#### Scenario: Workflow finishes a change

- **WHEN** the workflow ticks the last agent task of a change
- **THEN** it reports the change as built and lists the exact commands of the user steps

### Requirement: Secret scan matches a real key header

The `secret-scan` check SHALL match an AWS access key id and a PEM private key header with its five dashes on both sides. It SHALL not match text that names a key header without the dashes.

#### Scenario: Locale hint about a key

- **WHEN** the check runs on a tree whose only mention is a hint such as "starting with BEGIN PRIVATE KEY"
- **THEN** the check prints nothing and exits 1, which is a pass

#### Scenario: Pasted private key

- **WHEN** a scanned file holds a line with a PEM private key header with five dashes on both sides
- **THEN** the check prints that file and line and fails

### Requirement: One secret scan command everywhere

Every place that states the `secret-scan` command SHALL state the same pattern. The places are the project configuration, the five agents, the two workflow scripts, and the workflow guide.

#### Scenario: Reviewer compares the copies

- **WHEN** a reviewer searches the repository for the secret scan pattern
- **THEN** every copy outside the archive shows the same pattern

### Requirement: End-to-end check in the local check set

The local check set SHALL hold the check `e2e-suite`. Two cases SHALL make it run the full suite: the tasks of a change ask for an instance test, or the change touches the suite. Otherwise it SHALL report skipped. A missing suite install, Docker, stack image, or browser SHALL make it advisory. It SHALL never report passed without a run.

#### Scenario: Documentation-only change

- **WHEN** a change touches only Markdown and OpenSpec files
- **THEN** the gate reports `e2e-suite` skipped with its reason

#### Scenario: Change with an instance test on a machine without a browser

- **WHEN** the tasks ask for an instance test and the machine has no browser
- **THEN** the gate reports `e2e-suite` advisory and names the missing browser

#### Scenario: Image missing on the laptop

- **WHEN** the tasks ask for an instance test and the stack image is not on the machine
- **THEN** the gate reports `e2e-suite` advisory and names the user-run build command

#### Scenario: Repair run

- **WHEN** the verification repair workflow runs with no change
- **THEN** it reports `e2e-suite` skipped and boots no backend

### Requirement: Instance tests run through the suite

The delivery workflow and the feature builder SHALL run every instance test through the suite and its test stack. A new change that earns an instance test SHALL add a check file to the suite or extend one. It SHALL not add a scratch script outside the suite.

#### Scenario: New change with UI that meets a foreign stylesheet

- **WHEN** the spec creator writes the tasks of such a change
- **THEN** a task adds or extends a check file in the suite and a task runs `e2e-suite`

### Requirement: Named test targets for agents

The fork section of the root project instructions SHALL name the two targets an agent can test against: the Compose test stack on port 3010 and the laptop stack on `127.0.0.1:3380`. It SHALL state that the dev host and production stay user-run.

#### Scenario: Agent reads the project instructions

- **WHEN** an agent looks for a wiki to test against
- **THEN** the fork section names the Compose test stack and the laptop stack and nothing else

### Requirement: No secret in workflow artifacts

No task list, agent file, workflow script, or check output that this change produces SHALL hold a password, a token, or a private key. The secret scan test of this change SHALL build its sample key header at run time and delete the sample file.

#### Scenario: Positive test of the secret scan

- **WHEN** the implementer tests the new pattern with a sample header
- **THEN** the sample file exists only during the test and no tracked file holds the header
