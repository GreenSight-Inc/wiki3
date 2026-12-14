# site-loading-animation Specification

## Purpose
TBD - created by archiving change 14-add-loading-animation-setting. Update Purpose after archive.

## Requirements

### Requirement: The default animation is today's spinner

A site SHALL show the same spinner as before this change in every covered place until an administrator saves another choice. A new site SHALL start on the preset `ring`, the automatic color, and the speed 100.

#### Scenario: Site that never saved the setting

- **WHEN** an installation on an earlier commit upgrades and a reader opens a page of a site that never saved the setting
- **THEN** the header indicator and the loading overlay show the same ring, in the same colors and at the same pace as before the upgrade

#### Scenario: Theme screen after the upgrade

- **WHEN** an administrator opens Admin > Theme for that site
- **THEN** the preset reads "Ring", the color reads automatic, and the speed reads 100 percent

#### Scenario: New site

- **WHEN** an administrator creates a site and a reader opens one of its pages
- **THEN** the covered places show the ring

### Requirement: Administrator chooses the animation

Admin > Theme SHALL offer a card named "Loading and Saving Animation". It SHALL hold a preset picker with 12 presets, a color control, a speed control, and a live preview. Saving the screen SHALL store the three values for the current site only.

The presets are `ring`, `atom`, `orbit`, `radar`, `half-circle`, `hollow-dots`, `scaling-squares`, `swapping-squares`, `fulfilling-square`, `semipolar`, `flower`, and `trinity-rings`.

#### Scenario: Pick a preset

- **WHEN** an administrator picks "Atom" and saves
- **THEN** the site stores the preset `atom` and the preview shows the atom animation

#### Scenario: Another site is unchanged

- **WHEN** an administrator saves a preset for one site
- **THEN** the other sites keep their own preset

#### Scenario: Speed

- **WHEN** an administrator sets the speed to 200 percent
- **THEN** every preset completes a cycle in half of its own duration, and 50 percent doubles it

#### Scenario: Out of range value

- **WHEN** an API caller sends a preset name outside the list, or a speed below 50 or above 200
- **THEN** the request fails with status 400 and nothing is stored

### Requirement: The color is automatic or fixed

The color control SHALL offer "Automatic" and a fixed color. Automatic SHALL keep today's colors: the accent color in the header and white in the overlay. A fixed color SHALL apply to both places.

#### Scenario: Automatic

- **WHEN** the color is automatic and the site changes its accent color
- **THEN** the header indicator follows the new accent color

#### Scenario: Fixed color

- **WHEN** an administrator picks the color `#E91E63` and saves
- **THEN** the header indicator and the overlay spinner both draw in that color

#### Scenario: Clear the fixed color

- **WHEN** an administrator chooses "Automatic" after a fixed color and saves
- **THEN** the site stores no fixed color and today's colors return

### Requirement: The preview shows the draft

The card SHALL show a live preview that follows the draft values before the screen is saved. The preview SHALL show the spinner on the overlay backdrop and on the header color of the draft theme. The preview SHALL render in light mode and in dark mode.

#### Scenario: Preview before save

- **WHEN** an administrator changes the preset and has not saved
- **THEN** the preview shows the new preset and the page still shows the stored one

#### Scenario: Dark mode

- **WHEN** the reader or the site uses dark mode
- **THEN** the preview and every preset stay visible against their backdrop

### Requirement: The load indicator and the save overlay follow the setting

The page load indicator in the reader header and the full-screen loading overlay SHALL draw the chosen preset, color, and speed. The overlay is the one a page save shows. Its message text SHALL stay as before.

The progress bar along the top edge, the spinners inside buttons, tables, dialogs and side panels, the placeholder for a panel that has not loaded, and the admin header indicator SHALL stay unchanged.

#### Scenario: Page load

- **WHEN** a reader opens a page of a site that chose "Orbit" and the route is still loading
- **THEN** the header indicator shows the orbit animation

#### Scenario: Page save

- **WHEN** an editor saves a page on that site
- **THEN** the full-screen overlay shows the orbit animation with its message until the save ends

#### Scenario: Fixed places

- **WHEN** the site chose "Orbit" and a button inside a dialog is busy
- **THEN** the button shows its usual ring

### Requirement: Reduced motion slows the animation

Every preset SHALL slow to a calm pace when the operating system asks for reduced motion or when the reader turns on Reduce Motion in their profile. No preset SHALL freeze, because a frozen spinner reads as a hung page.

#### Scenario: Operating system setting

- **WHEN** the browser reports `prefers-reduced-motion: reduce`
- **THEN** each preset cycles no faster than once every two seconds, regardless of the speed setting

#### Scenario: Profile setting

- **WHEN** a reader turns on Reduce Motion in their profile
- **THEN** the same slow pace applies to the header indicator and the overlay

### Requirement: Only manage:theme changes the setting

The three values SHALL be written only through `PUT /sites/:siteId/theme`, which needs the global permission `manage:theme`. The general site update SHALL keep refusing a `theme` key. The values SHALL be served to every reader with the site theme.

#### Scenario: Caller with manage:theme

- **WHEN** a caller holding `manage:theme` sends `{ "loadingAnimation": "radar" }`
- **THEN** the response status is 200, the site stores `radar`, and the other theme keys are unchanged

#### Scenario: Caller without manage:theme

- **WHEN** a caller holding `manage:sites` but not `manage:theme` sends the same body
- **THEN** the response status is 403 and nothing is stored

#### Scenario: Reader

- **WHEN** an anonymous reader loads a page of the site
- **THEN** the site data they receive carries the three values, and no value is a secret

### Requirement: No secret in the output of this change

No secret SHALL appear in an API response, a log line, or a tracked file that this change produces.

#### Scenario: Stored values

- **WHEN** the setting is saved and served
- **THEN** it holds a preset name, an optional color, and a number, and nothing else
