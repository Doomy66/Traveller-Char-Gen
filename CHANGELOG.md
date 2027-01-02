# Changelog

## 1.5.0, 2027-01-02

- House rule (2 January 2027): a Marine post is filled and paid on Gun Combat
  alone. Before, Melee counted as well, so a good swordsman who was a poor
  shot was hired and paid as a good marine.
- Marines offered Heavy Weapons with a choice of speciality take portable,
  not vehicle or artillery. Crews with marines rolled from a given seed
  differ from before.

## 1.4.0, 2027-01-01

- Buying an Expert program asks which skill it is for, and the sheet names it:
  "Expert/2 (Medic)". Somebody with a neural jack, or a wafer jack and a neural
  link, can buy Expert/1 for physical skills too. TravellerOne runs them.

## 1.3.0, 2026-12-26

- The shops sell everything TravellerOne sells to carry on foot: a magazine
  for each weapon that takes one, listed under the weapon, and the Emergency
  Softsuit, Survival Kits, Bulkhead Patches, Iris Valve Opener and Portable
  Airlock. Names and prices match, so each application knows what was bought
  in the other.
- While editing, equipment the lists have a price for can be sold for half
  of it, whatever the Traveller came with included. Anything sold or removed
  can be put back with Undo while the sheet stays open.
- Several of the same thing are one line on the sheet and in the text
  export, "4 × Autopistol magazine".
- A crew member brought in from TravellerOne keeps their PSI, TER and rite of
  passage. Their file also notes the cash and equipment they came with, which
  TravellerOne reads to take back what was bought, sold and spent here.
- Starting equipment bought before an Undo goes back if the Traveller, once
  finished again, has too little cash for it. Before, cash went below zero.
- Undo on a finished Traveller no longer loses the name, goal and notes typed
  on the sheet.
- The shop keeps its place on the screen when you buy, so buying several of
  something is several clicks on the same button. Before, the list moved down
  under the mouse.
- Small craft crew are paid Cr2,000 a month, as a house rule. The crew table
  gives them no salary.

## 1.2.0, 2026-12-12

- Editing a finished sheet also opens the equipment lists, to buy gear and
  augments out of its cash. An augment that improves a characteristic
  changes it as it is fitted, so Strength Augmentation (STR +2) takes STR 7
  to 9. A higher level replaces the lower one fitted and adds the
  difference. Return, beside the Buy button of anything bought, refunds it
  and undoes what it changed, while the sheet stays open. Each item of
  equipment can also be removed by hand.
- The starting equipment shop has Return beside Buy too, and both shops list
  what you have bought above the items rather than below the long list.
- A Skill Augmentation's DM+1 shows on its skill's line on the sheet, as
  "aug +1" after the characteristic DMs. It adds to checks and leaves the
  level as it is.

## 1.1.0, 2026-12-10

- Aim for a role. The New Traveller form can name a ship's post (pilot,
  sensor operator, engineer and the rest), a narrower skill where the post
  has one, and the level wanted, 2 unless you change it. "Roll it all for
  me" then rolls Travellers the way TravellerOne hires crew, up to 40 of
  them, until one has the skill at that level, and keeps the closest if
  none does. Undo works on the one kept. "Finish for me" makes the choices
  someone wanting the job would.
- Making a Traveller yourself with a role set, the choices that help the job
  carry a blue tag: careers, assignments, skill tables and skills, and the
  rolls to give the job's characteristics. Rolls worth keeping for those
  characteristics are dashed with "keep for INT". The job's careers and
  assignments are listed first, and stay marked until the skill reaches 4.
  The sheet shows how you stand for the job.
- Characteristic rolls no longer come with a suggestion, and automatic
  Travellers place them at random. Before, the highest roll left went to
  each characteristic in turn, so every NPC had its best roll in STR and
  its worst in SOC.
- A choice that would give you nothing, such as a skill you already have at
  the level it gives, is greyed with the reason ("No gain: already at 1").
  You can still pick it. NPCs and "Finish for me" never take one while
  anything else is left. This covers events, skill choices, specialities,
  University and academy skills, the skills package, connections, talents
  and benefits. A skill table roll adds a level, so there a speciality is
  greyed only when it is at 4.
- Each question card has a key to its marks, and each colour has one
  meaning. Orange is the default an NPC would take, not advice. Blue is
  advice for your role. Green with a tick is a pick on a card that takes
  several. The option under the mouse gets a pale border.
- The sheet's skill list shows the characteristic DM each skill is usually
  checked with, taken from the Core Rulebook's own example checks: the
  characteristic they use most, or each one tied ("EDU +0 / SOC +1").
- A Skill Augmentation asks which of your skills it gives DM+1 with, and the
  sheet records it as "Skill Augmentation (Pilot)". A Traveller can have
  only one (CRB p106).
- "Finish for me" on a card asking for your own dice no longer hangs. It
  rolls them for you.
- Crews rolled from a given seed differ from before, since NPCs now skip
  choices that give them nothing.
- Gunners rolled for a crew post outside the Navy (and the Aslan fleet)
  take Gunner (turret) whenever they choose a speciality: only warships
  carry bays, spinal mounts and screens. Marines may take Gunner
  (ortillery) too, as orbital fire supports their landings. Navy gunners
  still choose freely, and a post asking for one speciality still gets it.

## 1.0.0, 2026-12-05

- Print asks whether to print the sheet alone (characteristics, skills,
  careers, finances, gear and people) or the sheet and the history, term by
  term. It offers your last choice first.
- Edit a finished sheet by hand: characteristics, age, skills (change a
  level, remove one, add one with its speciality) and money (cash, debt,
  pension, Ship Shares). A Traveller rolled here stops having Undo once
  edited, since the dice cannot replay hand changes; the sheet is kept as it
  stands and saves as a `.traveller` file.
- Open a TravellerOne saved game (`.travellerone`) and pick a crew member to
  bring in, for a solo adventure away from the ship. Their sheet comes
  across, and Finances shows what they would take from the ship if they left
  it on the save's date: their part of the pooled account and their stake in
  any paid-off ship. The figures are saved with the character, and
  TravellerOne ignores them when it loads the character back.
- Core Rulebook 2022 update: Vargr have STR -1, and the Noble career's event
  4 gives Animals (handling).
- House rule: a Traveller in the Army, Marines or Navy (or whose latest
  career was one of them) cannot take Gun Combat as archaic unless they
  already have it. Their arms are modern.
- House rule: the crew roller pays a scientist Cr4,000 a month, the same as
  a medic or sensor operator, since the crew table gives them no salary.
- The landing page has a Suggestions link beside What's new, and a link to
  TravellerOne's page under "Also for Traveller", where each application
  now has a line saying what it is.

## 0.4.1, 2026-11-19

- An ageing crisis now ends the career it happens in. A prisoner is released
  on medical grounds. Before, a prisoner whose characteristics had aged too
  low to beat the parole threshold could serve forty terms, with a crisis
  nearly every term. Automatic answers now finish the Traveller after a
  crisis.

## 0.4.0, 2026-11-16

- Open a character exported from Foundry VTT's Mongoose Traveller 2e system
  (right-click the actor, Export Data). It comes in as a finished sheet:
  characteristics, trained skills and specialities, careers rebuilt from its
  term records, associates, gear, cash and debts. Anything that could not be
  matched is listed. Save it here as a `.traveller` file to keep it.

## 0.3.1, 2026-11-16

- Career choices show each career's chance of qualifying, and careers you
  could not qualify for whatever you rolled (too many earlier careers, age,
  an ageing crisis) are shown but cannot be chosen.

## 0.3.0, 2026-11-16

- Crew for a military or service ship: a Service choice (Navy, Marines,
  Scout Service, Army, Merchant; Aslan Fleet and Warriors in the Glorious
  Empire). Every member is serving in it, and the crew table, CSV, Markdown
  and text show their rank. Marines on a Navy ship come from the Marines;
  captains and officers are commissioned.
- Each crew row can ask for a lowest rank in the service, such as a Navy
  captain of O4 Commander or better.
- Mustering-out weapons (and armour) show the skill they use and your level,
  list what you can use first, and suggest one of those, so NPCs get a
  weapon they have the skill for.
- Crew: Tactics (naval) also fills the Captain post, or can be insisted on.
- Crew: new posts from the High Guard ship sheets: Scientist, Small craft
  crew, and Pilot/Astrogator, Astrogator/Engineer and Captain/Pilot for one
  person doing two jobs.
- Crew: start from any of the 40 ships the Traveller Ship Designer comes
  with, or open a `.ship` file saved by it; the crew comes from the
  designer's own engine.
- Service crews: earlier careers are fine, but once in the service nothing
  else follows. Leaving it, even thrown out by a mishap, ends creation; the
  only move allowed is on to another of the service's careers, such as Fleet
  to Fleet Officer. They also leave once the job and rank are theirs, so they
  average about 28 rather than 35.
- The crew roller is opened from Quick NPCs ("Ship's crew") rather than its
  own card on the home screen.
- Crew screen: every visit starts afresh instead of restoring the last
  choices; choosing a Core ship starts its rows afresh, changing the
  service resets the ranks asked for, and Start afresh clears everything.

## 0.2.5, 2026-11-15

- Crew: posts with a speciality choice (Captain, Engineer, Gunner, Marine)
  can have more than one row, each with its own speciality, count and
  level. Reroll keeps the speciality and level the NPC was rolled for.

## 0.2.4, 2026-11-15

- Crew: the Engineer post can ask for one Engineer speciality (j-drive,
  m-drive, power or life support).

## 0.2.3, 2026-11-15

- Crew: the Gunner post can ask for a Gunner speciality (turret, ortillery,
  screen or capital).

## 0.2.2, 2026-11-15

- Crew: a captain can be filled by Leadership, Broker or Admin, or you can
  insist on one of them.

## 0.2.1, 2026-11-15

- Crew: the Marine post can ask for a Gun Combat speciality (archaic, energy
  or slug) instead of any Gun Combat or Melee.
- Starting equipment shows each item's skill and your level in it, and can
  list only what you have the skill for.

## 0.2.0, 2026-11-15

- Roll a ship's crew: the count and skill level wanted for each post
  (High Guard's crew table and the marine), or a Core ship's crew line to
  start from. Each post gets an NPC who can do the job, with salary,
  payroll, reroll and CSV, Markdown and text export.
- NPCs no longer always take the first speciality (Gun Combat was always
  archaic), the first two university skills, the first skills package or the
  dearest benefit item.

## 0.1.0, 2026-11-15

First version.

- Traveller creation to the Core Rulebook Update 2022: characteristics,
  background skills, university and the academies, the twelve careers,
  Prisoner, Psion, the draft and the Drifter, every event and mishap,
  commissions and advancement, ageing and anagathics, injury and medical
  bills, mustering out, pensions, skills packages and connections.
- Aslan and Vargr; the Glorious Empire careers for Aslan and human slaves.
- Benefits chosen from the Core equipment lists and the Central Supply
  Catalogue's augments; ships with quirks and mortgages.
- Starting equipment shop, printable sheet, text and Markdown export,
  `.traveller` save files, undo, resume.
- Quick NPCs and crowds with CSV export; a rules browser.
