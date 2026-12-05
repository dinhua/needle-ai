---
name: NEEDLE AI
description: A relay exchange zone where an agent's memory is the baton and passes only after six checks.
colors:
  tartan: "#b5432d"
  tartan-deep: "#8f321f"
  on-tartan: "#ffffff"
  on-tartan-2: "#fbeae5"
  grass: "#2e7a47"
  grass-tint: "#e2efe5"
  zone: "#e9b21b"
  zone-tint: "#fbf0cd"
  fault: "#a3122e"
  fault-tint: "#f8e0e4"
  ink: "#1d2220"
  ink-2: "#48514d"
  line: "#d3d8d1"
  ground: "#f1f2ee"
  paper: "#ffffff"
typography:
  display:
    fontFamily: "Barlow Condensed, Noto Sans TC, Microsoft JhengHei, sans-serif"
    fontSize: "38px"
    fontWeight: 700
    lineHeight: 1
  wordmark:
    fontFamily: "Barlow Condensed, Noto Sans TC, Microsoft JhengHei, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.02em"
  headline:
    fontFamily: "Noto Sans TC, Microsoft JhengHei, PingFang TC, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    lineHeight: 1.3
  title:
    fontFamily: "Noto Sans TC, Microsoft JhengHei, PingFang TC, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
  body:
    fontFamily: "Noto Sans TC, Microsoft JhengHei, PingFang TC, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Noto Sans TC, Microsoft JhengHei, PingFang TC, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
  numeral:
    fontFamily: "Barlow Condensed, Noto Sans TC, Microsoft JhengHei, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    letterSpacing: "0.02em"
    fontFeature: "tnum"
  data:
    fontFamily: "JetBrains Mono, ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "12.5px"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  plate: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  baton: "12px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "18px"
  xl: "24px"
  lane: "28px"
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-hover:
    backgroundColor: "#e8eae5"
  button-next:
    backgroundColor: "{colors.tartan}"
    textColor: "{colors.on-tartan}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-next-hover:
    backgroundColor: "{colors.tartan-deep}"
  button-disabled:
    textColor: "#7d8580"
  button-wallet:
    textColor: "{colors.on-tartan}"
    rounded: "{rounded.md}"
    height: "38px"
  button-wallet-next:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.tartan-deep}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  lane-plate:
    backgroundColor: "{colors.tartan}"
    textColor: "{colors.on-tartan}"
    rounded: "{rounded.plate}"
    padding: "5px 9px 4px"
  step-current:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.tartan-deep}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
  pill:
    backgroundColor: "{colors.ground}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "3px 10px"
  pill-on:
    backgroundColor: "{colors.grass-tint}"
    textColor: "{colors.grass}"
  pill-bad:
    backgroundColor: "{colors.fault-tint}"
    textColor: "{colors.fault}"
  status-tag:
    backgroundColor: "{colors.zone-tint}"
    rounded: "{rounded.plate}"
    padding: "0 8px"
---

# Design System: NEEDLE AI

## Overview

**Creative North Star: "The Exchange Zone"**

接力交接區。Memory is the baton; it passes from one agent's lane to the next only after six checks clear inside the zone. The whole screen is a track seen from above: a Tartan Track Red shell, lanes whose painted lines are the real layout grid, a yellow-bounded exchange zone in the middle, and a results table at the bottom that reads like an official result sheet.

The equipment is meant to read clearly, like competition equipment: defined 1.5px borders, flat surfaces, condensed scoreboard numerals, signage-grade plates. Colour carries meaning, not decoration. Green means passed, yellow marks the zone and checks in progress, crimson with diagonal hatching means failed, and the shell red marks structure plus the one button that is the next legal move. The ground is light. The direction rejects both the dark neon crypto dashboard and the grey card SaaS look.

Density is that of an operator console seen by an audience: three lanes side by side at desktop, every check visible at once, nothing hidden behind tabs.

**Key Characteristics:**
- Tartan red shell; painted lane lines double as the column grid.
- Six fixed check markers; only their state flips.
- Exactly four check states, each shown with an icon plus text, never colour alone.
- Action colour reserved for the single next step.
- Race-bib agent badges and painted lane-number plates.
- Barlow Condensed for scoreboard numerals only; JetBrains Mono for data only.

## Colors

A track-and-field palette on a light ground: one structural red, three signal colours, quiet green-grey neutrals.

### Primary
- **Tartan Track Red** (跑道磚紅, `tartan`): the header bar, lane-number plates, lane dividers, bib top bands, draft list bullets, and the fill of the next-step button. Text selection and caret use it too.
- **Deep Tartan** (`tartan-deep`): hover of the next-step button, current-step text in the step bar, inline links.
- **On Tartan** (`on-tartan`, `on-tartan-2`): pure white for primary text on red; the warm off-white for secondary header text, completed step discs, and the hovered wallet next state.

### Secondary
- **Infield Grass** (`grass`, `grass-tint`): passed. Passed check discs and ticks, the handed-over baton, success messages, the granted pill.

### Tertiary
- **Exchange Zone Yellow** (`zone`, `zone-tint`): the zone's top line and its two end posts, the baton at rest, checks in the 驗證中 state, the in-progress status tag, and the flash on a newly added result row.
- **Dropped-Baton Crimson** (`fault`, `fault-tint`): failed. Failed check disc and tick, the dropped baton, refusal text, error messages, the tampered pill. Fail areas also carry a 135° diagonal hatch of the tint.

### Neutral
- **Track Ink** (`ink`): body text, default button border and text, focus outline, bib border.
- **Ink Secondary** (`ink-2`): labels, hints, metadata, the idle 待驗 text.
- **Chalk Line** (`line`): input borders at rest, section dividers, idle check discs and ticks.
- **Infield Ground** (`ground`): page background, the side lanes, neutral pills.
- **Paper** (`paper`): the centre exchange zone lane, inputs, buttons, bibs, the wallet panel.

### Named Rules
**The One Next Step Rule.** Only the button for the next demo step carries the action colour (tartan fill, white bold text). Every other button is paper with an ink border. Move the colour when the script advances; never show two at once.

**The Signal Trio Rule.** Green means passed, yellow means the zone or checks in progress, crimson plus hatching means failed. Don't use these three colours decoratively.

**The Not Colour Alone Rule.** Every state carries an icon and a word (通過, 失敗, 已授權, 已被竄改) alongside its colour; fail also adds the diagonal hatch.

## Typography

**Display Font:** Barlow Condensed (with Noto Sans TC, Microsoft JhengHei)
**Body Font:** Noto Sans TC (with Microsoft JhengHei, PingFang TC, system-ui)
**Label/Mono Font:** JetBrains Mono (with ui-monospace, Cascadia Mono, Consolas)

**Character:** A stadium scoreboard condensed face for numbers and marks, with a plain, sturdy Traditional Chinese sans for everything people read. Mono appears only where the content is machine data.

### Hierarchy
- **Display** (Barlow 700, 38px, 1): the bib letter. Lane plate numerals use the same face at 22px.
- **Wordmark** (Barlow 700, 30px, 0.02em): NEEDLE AI in the header.
- **Headline** (Noto 700, 21px, 1.3): lane titles (Agent A, 交接區, Agent B). Section heads in the results area sit at 18px.
- **Title** (Noto 700, 16px): sub-sections such as 交接草稿 and 使用者控制, with a 12.5px regular note beside them.
- **Body** (Noto 400, 15px, 1.6; 14.5px on mobile): running text and inputs (14.5px/1.7). Agent B's answer is set larger (17px, 1.85).
- **Label** (Noto 500, 13–13.5px): field labels, step names, check states (12.5px), hints.
- **Numeral** (Barlow 600, 16px, tabular): step numbers, wallet balance, version and block columns in the results table.
- **Data** (JetBrains Mono 400, 12.5px, tabular): hashes, addresses, identities, block height.

### Named Rules
**The Scoreboard Face Rule.** Barlow Condensed is only for numbers and marks: wordmark, bib, lane numbers, step numbers, balance, table numerals. It never sets Chinese UI text or sentences.

**The Mono Is Data Rule.** JetBrains Mono is only for hashes, addresses, identities, and block numbers. Never for labels or headings.

## Layout

The page is a sticky header bar (min 64px) above a three-lane track, with the results table below. The lanes form a grid of `1fr 1.18fr 1fr`; the wider centre lane is the exchange zone on paper, the side lanes sit on the ground colour. Lanes are separated by 2px tartan lines, and the track closes with the same line along its bottom: the lane lines are the column grid, not decoration. Lanes are padded 24px 28px 32px; the zone strip bleeds to the lane edges with negative margins.

The six check markers sit in a fixed 6-column grid under the zone line. Their positions never move; only the state flips (a 240ms rotateX flip). The baton slides between marker positions.

Spacing rhythm is small and steady: 4, 8, 12, 18, 24, 28px. Sections inside a lane are separated by 1.5px chalk dividers with 18px above the content and 26px before the divider.

Responsive:
- **≤1420px:** header gap tightens, tagline hides, the step bar becomes compact (number discs only; the label is shown only on the current step).
- **≤1160px:** the header becomes two rows: brand and wallet on top, steps then network status below; steps scroll horizontally.
- **≤1100px:** lanes stack into one column; the vertical lane lines become 2px tartan top borders.
- **≤640px:** lane padding drops to 18px, wallet balance hides, the wallet panel becomes fixed and full-width, control rows wrap their actions, and the results table turns into two-column stacked rows with no header.
- **Reduced motion:** all animations and transitions shrink to 1ms, one iteration.

## Elevation & Depth

Flat by default. Lanes, the zone, controls, and the table have no shadow; depth comes from the ground/paper split and from borders. Shadows appear only on four physical objects: the header bar resting over the track, the wallet dropdown, the bibs pinned to the lane, and the baton.

### Shadow Vocabulary
- **Bar lift** (`box-shadow: 0 2px 10px -4px rgba(80, 22, 10, 0.45)`): the sticky header bar, warm-tinted to the red.
- **Popover** (`box-shadow: 0 12px 32px -8px rgba(29, 34, 32, 0.35), 0 2px 6px rgba(29, 34, 32, 0.12)`): the wallet panel only.
- **Pinned bib** (`box-shadow: 0 1px 2px rgba(29, 34, 32, 0.12), 0 6px 12px -6px rgba(29, 34, 32, 0.28)`): the race bib, which is also tilted ±2°.
- **Baton** (`box-shadow: 0 3px 8px -3px rgba(29, 34, 32, 0.45)`): the baton riding the zone line.

### Named Rules
**The Equipment Only Rule.** Shadows belong to physical objects (bar, panel, bib, baton). Never put a shadow on a lane, a section, a button, a pill, or the table.

## Shapes

Shapes are small and signage-like. Plates, bibs, and tags use 3px corners; step chips, markers, and icon buttons 4px; buttons and inputs 6px; the wallet panel 8px. Fully round shapes are kept for things that are round in the world: check discs, step discs, the network dot, pills, and the 12px-radius baton capsule. Borders are 1.5px for equipment (buttons, inputs, bibs, discs, dividers); lane lines and table header rules are 2px; zone lines are 3px. Failure is shown with a 135° diagonal hatch (6px stripes on markers, 5px on the baton).

## Components

### Buttons
Clear, like competition equipment.
- **Shape:** 6px corners, 1.5px border, 40px high (34px small).
- **Default:** paper fill, ink border and text, Noto 500 14.5px. Hover tints to a light grey-green; active nudges down 1px.
- **Next step:** tartan fill and border, white bold text; hover goes to deep tartan. Only one at a time (see The One Next Step Rule).
- **Disabled:** transparent, chalk border, grey text, not-allowed cursor.
- **Busy:** the icon spins and the cursor shows progress.
- **Wallet (on the red bar):** transparent with a white border; next step inverts to a paper fill with deep tartan text.
- **Text button / icon button:** underlined ink-2 text; 28px borderless icon square that takes the ground colour on hover.

### Pills and Tags
- **Pill:** fully round, 3px 10px, 13px 500 with a 14px icon. Neutral on ground; 已授權 on grass tint; 已被竄改 on fault tint.
- **Status tag:** 3px corners on zone tint, for the in-progress status inside the draft.

### Inputs / Fields
- **Style:** paper, 1.5px chalk border, 6px corners, 14.5px/1.7 text; text inputs 40px high, textarea grows with content from 4 to 12 lines and compacts to exactly 3 lines once a draft exists.
- **Hover / Focus:** border darkens on hover; on focus the border becomes ink and no outline glow is added.
- **Focus (global):** 2px ink outline, 2px offset.

### Navigation (step bar)
The six script steps sit in the red bar. Each step is a 24px circled Barlow numeral plus a label in off-white. Done steps fill their disc with off-white and show a check; the current step becomes a paper chip with deep tartan bold text and a tartan disc. Compact behaviour is in Layout.

### Race Bib (signature)
Agent badge: 60×68px paper card, 1.5px ink border, 3px corners, a flush 15px tartan top band reading NEEDLE in 9.5px spaced Barlow, a 38px Barlow letter, four safety-pin dots at the corners, tilted -2° (Agent A) or +2° (Agent B), with the pinned-bib shadow. Intentionally tight.

### Lane Plate (signature)
Painted lane number at the top right of each agent lane: tartan plate, 3px corners, 12px 第 / 道 with a 22px Barlow numeral (第1道, 第3道).

### Exchange Zone and Baton (signature)
A 3px zone-yellow line with 26px end posts spans the zone. Below it, six markers (身分, 授權, 版本, 密文, 雜湊, 解密) each have a tick, a 30px round icon disc, a bold 15px label, and a 12.5px state word. Exactly four states:
- **待驗:** chalk disc, grey dot, ink-2 text.
- **驗證中:** zone-tinted disc with a zone border and a spinning icon; tick turns yellow.
- **通過:** grass disc, white check, grass state text.
- **失敗:** fault disc, white cross, bold fault text, the whole marker hatched.
Markers after a failure return to 待驗 and dim to 45% opacity. The baton is a 58×24px yellow capsule with an ink border and a Barlow version label (V1). It slides between markers (260ms), turns grass when handed over, and on failure turns hatched crimson, falls and tilts about -30° (520ms). Empty baton sits at 35% opacity.

### Results Table
Result-sheet table: 2px ink rule under the header, 1px chalk row lines, Barlow numerals in the version and block columns, mono hashes, a zone-tint flash on new rows (600ms).

## Do's and Don'ts

### Do:
- **Do** keep the shell in Tartan Track Red and draw lane divisions as 2px tartan lines that are the real column grid.
- **Do** give the action colour to exactly one button: the next step in the script.
- **Do** show every check state with an icon plus a word, and hatch failures diagonally.
- **Do** keep the six markers in fixed positions and flip only their state.
- **Do** use Barlow Condensed for numerals and marks, Noto Sans TC for UI text, JetBrains Mono for data only.
- **Do** keep surfaces flat; reserve shadows for the bar, wallet panel, bibs, and baton.

### Don't:
- **Don't** build a dark neon crypto dashboard or a grey card SaaS layout.
- **Don't** add a fifth check state or rely on colour alone to tell states apart.
- **Don't** use green, yellow, or crimson for decoration; they are the pass, zone/in-progress, and fail signals.
- **Don't** give a second button the tartan fill at the same time as the next step.
- **Don't** put shadows on lanes, sections, buttons, or pills.
