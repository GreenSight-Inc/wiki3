# mail-failure-alert Specification

## Purpose
Tells every administrator, on every page of the wiki, that notification emails failed recently, until one administrator dismisses the alert.

## Requirements

### Requirement: Recent mail failure status route
The wiki SHALL answer `GET /_api/system/notifications/mail-alert` for a caller who holds `manage:system`. The response SHALL be `{ failedCount, dismissedAt, notificationCount, otherMailCount, notConfiguredCount }`. `notificationCount` SHALL count the notification entries given up on, by the rule of the failed count on Admin, Notifications. `otherMailCount` SHALL be the count of failed sends of other mail. `notConfiguredCount` SHALL be the count of sends wanted while mail was not configured. `failedCount` SHALL be the sum of the three. A notification entry SHALL count when it was last updated in the last 24 hours and not before the last dismissal. A count of other mail SHALL show only while its last failure is in the last 24 hours and not before the last dismissal. It SHALL show 0 otherwise. `dismissedAt` SHALL be the time of the last dismissal or null.

#### Scenario: Failures in the last day
- **WHEN** three notification entries reached the failed state and one welcome mail failed within the last 24 hours and nobody dismissed the alert
- **THEN** the route answers 200 with `failedCount` 4, `notificationCount` 3, `otherMailCount` 1, `notConfiguredCount` 0, and `dismissedAt` null

#### Scenario: Old failures only
- **WHEN** the only failed entries and failures of other mail are more than 24 hours old
- **THEN** the route answers 200 with `failedCount` 0 and each part 0

#### Scenario: Run of failures over a day
- **WHEN** a failure of other mail happened 40 hours ago, another 20 hours ago, and a third just now
- **THEN** `otherMailCount` is 3, because no two failures were more than 24 hours apart

#### Scenario: Failures before the dismissal
- **WHEN** an administrator dismissed the alert after the last failed entry and the last failure of other mail
- **THEN** the route answers 200 with `failedCount` 0 and `dismissedAt` set to the dismissal time

#### Scenario: Caller without the permission
- **WHEN** a signed-in caller without `manage:system` or a guest calls the route
- **THEN** the wiki refuses the request with the error the permission hook gives for a missing global permission, and the body holds no count

#### Scenario: Personal access token
- **WHEN** a caller sends a personal access token to the route
- **THEN** the bearer hook refuses the token, because the route declares no token scope

#### Scenario: Status route after the upgrade
- **WHEN** an installation on the commit before this change boots on this change
- **THEN** no migration runs for it, `otherMailCount` and `notConfiguredCount` read 0, and `notificationCount` counts the failed entries as before

### Requirement: Instance-wide dismissal
The wiki SHALL answer `POST /_api/system/notifications/mail-alert/dismiss` for a caller who holds `manage:system`. It SHALL store the current server time as the dismissal time for the whole instance. That one time SHALL apply to the failed notification entries and to both counts of other mail. The route SHALL also reset both counts of other mail to zero. It SHALL answer `{ ok: true, message }`. It SHALL record the action `dismissMailAlert` of kind `admin` in the audit log. A caller without `manage:system` SHALL receive the error of the permission hook, and the dismissal time SHALL stay unchanged.

#### Scenario: Administrator dismisses the alert
- **WHEN** an administrator calls the dismiss route
- **THEN** the route answers 200 with `ok` true and the audit log holds one `dismissMailAlert` entry
- **AND** the status route answers `failedCount` 0 for every administrator

#### Scenario: A failure after the dismissal
- **WHEN** a notification entry, a mail, or a not-configured send fails after the dismissal
- **THEN** the status route counts it again

#### Scenario: Caller without the permission
- **WHEN** a caller without `manage:system` calls the dismiss route
- **THEN** the wiki refuses the request and the stored dismissal time does not change

#### Scenario: Installation on the earlier commit
- **WHEN** an installation on the commit before this change boots on this change
- **THEN** the dismissal time reads as before with no data change, and the status route counts every failure of the last 24 hours after it

#### Scenario: Instance with several processes
- **WHEN** an administrator dismisses on one instance of the wiki
- **THEN** the status route answers `failedCount` 0 on every instance that shares the database
- **AND** a later failure of other mail starts its count again at 1

### Requirement: Mail failure banner in the main layout
The main layout SHALL show a red banner to a reader who holds `manage:system` when the status route answers a `failedCount` above zero. The banner SHALL give one line for each part above zero. The line for failed notifications SHALL state the count. The line for other mail SHALL state the count. The line for the not-configured case SHALL state the count and say that mail is not configured. The banner SHALL link to Admin, Mail when the second or third part is above zero. It SHALL link to Admin, Notifications when the first part is above zero. It SHALL offer a Dismiss button. The banner SHALL look the same in light mode and in dark mode. The admin area, the profile, and the other layouts SHALL NOT show it.

#### Scenario: Administrator with recent failures
- **WHEN** an administrator opens a page while the status route answers `failedCount` 5 from `notificationCount` 5
- **THEN** the banner shows the count 5, a link to Admin, Notifications, and a Dismiss button

#### Scenario: Administrator with failed notifications only
- **WHEN** an administrator opens a page while the status route answers `notificationCount` 5 and the other parts 0
- **THEN** the banner shows the count 5, a link to Admin, Notifications, and a Dismiss button
- **AND** the banner shows no link to Admin, Mail

#### Scenario: Administrator with a failure of other mail
- **WHEN** an administrator opens a page while the status route answers `otherMailCount` 2
- **THEN** the banner shows the count 2 on a line about other email, a link to Admin, Mail, and a Dismiss button

#### Scenario: Mail is not configured
- **WHEN** an administrator opens a page while the status route answers `notConfiguredCount` 1
- **THEN** the banner shows a line that says an email was wanted and mail is not configured, with a link to Admin, Mail

#### Scenario: Several parts at once
- **WHEN** the status route answers a count above zero for two parts
- **THEN** the banner shows one line for each of the two parts and both links

#### Scenario: Administrator dismisses from the banner
- **WHEN** the administrator clicks Dismiss and the dismiss route answers 200
- **THEN** the banner disappears at once and stays hidden on the next page load

#### Scenario: Dismiss fails
- **WHEN** the dismiss route answers an error
- **THEN** the banner stays and the wiki shows an error message

#### Scenario: No recent failures
- **WHEN** the status route answers `failedCount` 0
- **THEN** no banner shows

#### Scenario: Reader without the permission
- **WHEN** a guest, an ordinary user, or an account with `access:admin` alone opens a page
- **THEN** no banner shows and the browser sends no request to the status route

#### Scenario: Status route fails
- **WHEN** the status route answers an error or does not answer
- **THEN** no banner shows and the page renders as usual

### Requirement: No secret in the alert
No secret SHALL appear in the two routes, the audit entry, the stored counter, the log lines of the recorder, or the banner. That covers a recipient address, a mail server host name, a mail server credential, and an OAuth2 token. The stored counter SHALL hold only counts, times, a template name, and a fixed reason class. It SHALL NOT hold the error text. The change SHALL add no secret to a tracked file.

#### Scenario: Response content
- **WHEN** an administrator reads the status route response or the `dismissMailAlert` audit entry
- **THEN** it holds only counts, the dismissal time, and the fixed message, and no address or credential

#### Scenario: Error text with an address
- **WHEN** the mail server refuses a recipient and its error text names the address
- **THEN** the stored counter holds the reason `rejected` and no error text
- **AND** neither the status route nor the log line of the recorder shows the address

#### Scenario: Token failure
- **WHEN** a Microsoft 365 token request fails and its error text names the tenant
- **THEN** the stored counter holds the reason `auth` and no part of the error text

### Requirement: Failures of other mail are counted
The wiki SHALL count each failed send of a mail that is not a notification mail and not the admin test mail. That covers the welcome mail, the password reset mail, the admin password reset notice, and any later template. The count SHALL live in one stored counter shared by every process and instance. A process SHALL raise the count in the database in one step, with no earlier read. The caller SHALL receive the original send error.

#### Scenario: Password reset fails
- **WHEN** the mail server is down and a user asks for a password reset
- **THEN** the send fails and the caller receives its usual error
- **AND** `otherMailCount` rises by 1 and the stored reason is `connection`

#### Scenario: Welcome mail refused
- **WHEN** the mail server rejects the welcome mail with a response code
- **THEN** `otherMailCount` rises by 1 and the stored reason is `rejected`

#### Scenario: Test mail fails
- **WHEN** an administrator sends a test mail from Admin, Mail and the send fails
- **THEN** the screen shows the error as before and the counter does not change
- **AND** the status route counts nothing for it

#### Scenario: Notification mail fails
- **WHEN** a notification mail fails
- **THEN** its entries count in `notificationCount` by the existing rule and `otherMailCount` does not change

#### Scenario: Two processes fail at once
- **WHEN** two processes of the wiki fail a send at the same moment
- **THEN** the count rises by 2

#### Scenario: Counting fails
- **WHEN** the database refuses the counter update
- **THEN** the caller still receives the original send error and the wiki writes one warning line without an address

### Requirement: The counter keeps a fixed record
The counter SHALL keep for each kind the count, the first and last time, and the last template. For failed sends it SHALL also keep the last reason. The reason SHALL be `timeout`, `connection`, `auth`, `rejected`, or `other`. A failed OAuth2 token request SHALL have the reason `auth`.

#### Scenario: Token request fails
- **WHEN** a Microsoft 365 token request fails during a send
- **THEN** the stored reason is `auth`

#### Scenario: Unknown error
- **WHEN** a send fails with an error that has no known code
- **THEN** the stored reason is `other`

### Requirement: The counter of other mail restarts
The wiki SHALL restart a count of other mail at 1 when 24 hours pass with no failure of its kind. The dismiss route SHALL also restart it. A process SHALL count at most one failure a second for the same template and kind. The counter SHALL be one settings row, outside the `notifications` settings.

#### Scenario: A quiet day
- **WHEN** the last failure of other mail is more than 24 hours old and a new one happens
- **THEN** `otherMailCount` is 1 and the first time is the time of the new failure

#### Scenario: A burst of failures
- **WHEN** one process fails the same template 50 times within one second
- **THEN** the counter rises by 1

#### Scenario: Settings saved from a stale process
- **WHEN** a process saves the notification settings from an older copy of them
- **THEN** the counter of other mail keeps its count

#### Scenario: Unchanged storage layout
- **WHEN** an installation boots on this change
- **THEN** no migration and no new table are created, and no startup check runs for the counter

### Requirement: Mail that is not configured is counted
The wiki SHALL count an attempt to send a mail while no SMTP host and sender address are set. An attempt is a call of the send function, a registration refused for lack of a confirmation mail, or a refused password reset request. The count SHALL be kept in the same counter, under its own kind, with the template name. The wiki SHALL NOT count the test mail, the optional welcome mail of a registration, or a refusal that an administrator reads in the admin area.

#### Scenario: Password reset with no mail
- **WHEN** mail is not configured and a visitor asks for a password reset
- **THEN** the request fails as before and `notConfiguredCount` rises by 1
- **AND** the banner of an administrator says an email was wanted and mail is not configured

#### Scenario: Registration that must be confirmed
- **WHEN** mail is not configured and a visitor registers on a strategy that checks addresses
- **THEN** the registration is refused as before and `notConfiguredCount` rises by 1

#### Scenario: Registration on a wiki without mail
- **WHEN** mail is not configured, the strategy does not check addresses, and a visitor registers
- **THEN** the account is created and `notConfiguredCount` does not change

#### Scenario: Administrator action on a wiki without mail
- **WHEN** mail is not configured and an administrator asks for a welcome mail or a test mail
- **THEN** the screen shows the refusal as before and `notConfiguredCount` does not change

#### Scenario: Mail is configured later
- **WHEN** an administrator configures mail after an attempt was counted
- **THEN** the count still shows until 24 hours pass or an administrator dismisses the alert

### Requirement: SMTP time limits
The wiki SHALL stop an SMTP send that makes no progress. It SHALL wait at most 15 seconds to open the connection, 15 seconds for the greeting, and 30 seconds for a reply on an open connection. The limits SHALL cover every mail, including notification mail from a worker thread. A send that hits a limit SHALL fail. The wiki SHALL count it with the reason `timeout`, except a test mail or a notification mail.

#### Scenario: Unreachable mail host
- **WHEN** nothing answers at the mail host and a user asks for a password reset
- **THEN** the request ends with the usual mail error within about 15 seconds and not after minutes

#### Scenario: Host that never greets
- **WHEN** the mail host accepts the connection and never sends a greeting
- **THEN** the send fails after about 15 seconds with the reason `timeout`

#### Scenario: Host that stops answering
- **WHEN** the mail host goes silent after the greeting
- **THEN** the send fails after about 30 seconds of silence

#### Scenario: Healthy mail host
- **WHEN** the mail host answers within the limits
- **THEN** the send succeeds as before and nothing is counted

#### Scenario: Test mail to a dead host
- **WHEN** an administrator sends a test mail and the host does not answer
- **THEN** the screen shows the timeout error within about 15 seconds and nothing is counted
