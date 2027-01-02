# Traveller Character Generator: specification

The contract for the generator. Code and tests cite these clauses. Page
numbers are printed pages. CRB is the *Traveller Core Rulebook Update 2022*,
GE is *Glorious Empire*, CSC the *Central Supply Catalogue Update 2023*, HG
*High Guard Update 2022*.

## Contents

1. Purpose
2. Sources
3. The rules as data
4. The Traveller
5. The conversation: decisions, dice and undo
6. Applying the rules
7. Mustering out
8. The order of creation
9. Output
10. The application
11. Rulings and open questions
12. Crews
13. Importing from Foundry VTT
14. TravellerOne crew, and editing a sheet

## 1. Purpose

1.1 Make a Traveller exactly as CRB pp8-57 does it, term by term, with every
die shown and every decision left to the player.

1.2 Make NPCs, one or a crowd, by the same rules with the choices made
sensibly for them.

1.3 Nothing is hidden in code: every table is transcribed once as data and
the engine reads it (3).

## 2. Sources

2.1 CRB pp8-57: characteristics, background skills, pre-career education,
the twelve careers, Prisoner, Life Events, benefits, ageing, injury, medical
bills, skills packages, Aslan and Vargr. CRB pp58-72 for the skill list.
CRB pp228-237 for PSI, talents and the Psion career. CRB pp97-149 for the
equipment benefits draw on; CRB pp188-227 for the ships.

2.2 GE pp56-72: the Glorious Empire careers (Fleet, Fleet Officer, Warrior,
Warrior Officer, Landless One, Slave) and the chapter's rules for Aslan and
human slaves.

2.3 CSC: augments beyond the Core list, offered for Cybernetic Implant and
Combat Implant benefits.

2.4 The repository holds none of Mongoose's prose. Table text is summarised in
our own words; numbers, names and skills are the book's.

## 3. The rules as data

3.1 `src/rules/types.ts` defines a career: qualification, commission,
assignments with survival and advancement, skill tables, rank tables, the
benefit columns, the six mishaps and eleven events, and flags for basic
training, changing assignment, medical bills and pension.

3.2 **Gain grammar.** A skill table entry, rank bonus or gain effect is text:
`Skill` (+1), `Skill (spec)`, `Skill (any)`, `Skill N` (set to N if higher),
`STAT +N`, `STAT N` (raise to at least N), `A or B`, `A, B or C`,
`A and B`, `Skill (x or y)`, `N Ship Shares`, `1D Ship Shares`,
`N Clan Shares`, `CrN`, `Any Talent`, `Any skill`, and options tagged
`[male]`, `[female]`, `[slave]`, `[aslan]`, `[human]`.

3.3 **Check grammar.** `STAT N+`, `STAT or STAT N+`, `Skill N+`,
`A N+, B N+ or C N+`, `Rite N+` and plain `N+`. The best option for the
Traveller is used. During creation a check adds only the characteristic DM or
the skill level, never both (CRB p11). An untrained skill is DM-3, less
Jack-of-all-Trades.

3.4 **Benefit grammar.** The gain grammar plus named benefits (Weapon, Gun,
Blade, Armour, Cybernetic Implant, Combat Implant, Augmentation, Scientific
Equipment, Personal Vehicle, TAS Membership, Contact, Ally, Free Trader, Lab
Ship, Yacht, Scout Ship, Ship's Boat, and GE's Brotherhood of the Empire,
Courier, Transport, External or Aslan Ally, Freedom, Secret School, Aslan
Contact).

3.5 **Effects.** Events and mishaps carry a list of effects (types.ts
`Effect`): gain, any skill, improve an existing skill, choose, optional,
check with pass, fail and natural-2 branches, a sub-roll, associates,
converting an associate, benefit DMs and rolls, advancement, qualification
and survival DMs, promotion, commission, rank change, mishap, injury, life
event, another career's table, leave, stay, must continue, a forced next
term, the war draft, a PSI test, cash, parole, failing to graduate, a note,
and named specials.

3.5.30 **Specials** are rules only one table has, each a function in
`SPECIALS` (src/engine/effects.ts): `injureAssociate`, `possession`, `distinctSpecialities`,
`injuryBest2`, `unusualEvent`, `associateIfNone`, `byAssignment`,
`skillRoll`, `gambleBenefitRolls`, `wagerBenefitRolls`, `hireLawyer`,
`tutorChallenge`, `warDraft`, and for GE `onlyLandlessOrOutlaw`,
`termsAsQualifyDM`, `combatImplant`, `setStat`, `loseAssociate`,
`leaveEmpire`, `mercenaryEvent`, `redemption`, `cashBenefitRoll`,
`changeAssignment`, `death`, `returnToCareer`.

3.6 A test parses every string in every table and checks every table has its
book shape: six-row skill tables, seven ranks, events 2 to 12, mishaps 1 to 6,
matching benefit columns, and every special defined.

## 4. The Traveller

4.1 `src/engine/character.ts` holds the Traveller as plain data:
characteristics now and as rolled, skills, careers, terms, associates, cash,
debt, shares, pension, possessions, ships, history, and the flags creation
needs (drafted, education, psionics, anagathics, ageing crisis, one-shot
DMs, a forced next term).

4.2 **Skills.** A skill with specialities is held as a general level 0 plus a
level per speciality; a skill without is a single level. Gaining a level in a
skill with specialities asks which (CRB p58). No skill passes 4 during
creation, and total skill levels may not pass 3 x (INT + EDU) (CRB p18);
an increase that would is lost and the history says why.

4.3 **Characteristics** are capped at the species' maximum (15). SOC above
the cap becomes Ship Shares (CRB p47).

## 5. The conversation: decisions, dice and undo

5.1 Creation is one async function. It stops at every decision (`Ctx.one`,
`Ctx.many`, `Ctx.number`, `Ctx.yes`) and every roll (`Ctx.roll`).

5.2 Whoever answers implements `Answerer`: the screen, the random NPC
answerer, a test. The engine offers a default (`hint`) with each question,
which the automatic answerer takes. A question with one possible answer is
not asked. The default is not advice: some exist only so automatic
Travellers differ, such as the career on "what next?" (one the Traveller
qualifies for on 7+, picked by the name), when to stop at the end of a term
(after 2 to 6 terms, by the name), and which of equally good benefit items to
take. The screen marks the default with an orange border, and its key says it
is the default an NPC would take, not advice. Advice is only ever for a role
(5.5.1), in blue. Assigning characteristic rolls has no default: the book
favours no characteristic, and taking the highest roll left each time would
give every automatic Traveller its best in STR and its worst in SOC. The
automatic answerer places the rolls at random, as if rolled in order.
An option that would give nothing (a skill the Traveller already has at the
level it sets, or one at the limit) is greyed with the reason ("No gain:
already at 1") but can still be picked; it is never the default, and the
automatic answerer takes it only when nothing else is left. That holds for
every skill choice: events, "one of", specialities, any skill, the skills
package, University and academy skills, talents and benefits. A skill table
roll adds a level, so there only a skill at the limit gives nothing. Any card
with marks on its options has a key under them saying what each mark means.
The marks never share a colour, and each colour has one meaning: orange the
NPC default, blue advice for the role, a dashed border a roll kept back for
the role, grey no gain, green with a tick
a pick on a card that takes several, a pale border the option under the mouse
and a dotted ring keyboard focus. "Finish for me" on a manual dice card rolls
those dice and every later one.

5.3 Every answer and every die goes into a transcript. Replaying the
transcript rebuilds the Traveller exactly. Undo replays the transcript up to
the last decision and asks it again; dice after that decision are rolled
afresh. A saved `.traveller` file is the setup, settings, transcript and the
edits made after creation.

5.4 With manual dice on, every roll asks for the dice the player threw.

5.5 **Aiming for a role.** The setup may name a ship's post to aim for (a
crew position, 12), any narrower skill it offers (Engineer (j-drive)), and
the skill level wanted, 1 to 4 (2 unless changed; a file saved before the
level could be chosen was aimed at 1). It is kept in the settings as `aim`. It changes no rule; it changes who
answers for the player. "Finish for me" then answers as the crew roller does
(12): the careers and assignments that teach the job, the post's
characteristics for the best rolls, the tables and specialities that hold
its skill, staying in until it is at that level. "Roll it all for me" goes
further, as TravellerOne hires crew: it rolls Travellers that way until one
has the post's skill at that level, at most 40, and keeps the first who does
(or the closest). That one is replayed from its transcript, so Undo works.
The finished screen says how it went, and how many were rolled, until an
Undo or a reopened file makes that count about some other Traveller. Going
Home stops the rolling.

5.5.1 **Hints for the role.** A player making every choice sees the job's
choices marked in blue on each question, tagged with the post: the best rolls for
the post's characteristics, the careers and assignments that teach it, the
skill tables, skills and specialities that hold it, and continuing a career
that teaches it. On the career and assignment lists the job's own come
first, in book order, the rest after. The level aimed at is enough for the
job, but the job's careers, assignments and staying on in them
stay marked past it, toward a better skill, until it is at the creation limit
of 4. "Finish for me" still finishes as the crew roller does: it starts
adventuring once the skill is at the level aimed at and two to four terms
are served. At level 2 every post is filled within the 40 tries almost every
time (a Marine with Gun Combat (archaic), which no military career teaches,
falls short about one time in thirteen). Characteristic rolls,
which otherwise carry no default (5.2), get advice only for the post's own
characteristics: the roll kept for each, best to the most important. For any
other characteristic no roll is better than another for the job, so none is
marked; a line on the card says which rolls to keep back and for what,
and those rolls are faded and tagged ("keep for INT"), still to be picked if
the player likes. The sheet shows how they stand while they are being made ("needs Engineer (j-drive) 1; has
Engineer (j-drive) 0").

## 6. Applying the rules

6.1 A characteristic check is 2D + DM; a skill check 2D + level.

6.2 Skill table rolls: the player picks any table available (Advanced
Education needs its EDU, Officer needs a commission), rolls 1D, and applies
the row.

6.3 Effects apply in order. Mishaps eject unless they say otherwise; a
Prisoner is never ejected (CRB p52). An event that ends in an ejecting mishap
ends the term there, before advancement.

6.4 **Injury** (CRB p49): the player picks which characteristics take the
loss. Medical care is then offered: 2D + rank on the career's Medical Bills
row sets the share the employer pays, the rest at Cr5,000 a point is debt.

6.5 **Psionics** (CRB p228): PSI is 2D minus terms served, tested when an
event allows and the setting has psionics on. Talents are attempted in the
player's order with the learning DM and DM-1 per earlier attempt;
Telepathy first is automatic. A talent gained on a Psion skill table that the
Traveller lacks is a chance to learn it.

6.9 Specials: see 3.5.30.

## 7. Mustering out

7.1 Benefit rolls: one per term served without losing it, plus events, plus
1, 2 or 3 for highest rank 1-2, 3-4, 5-6 (CRB p46). Rank 5+ adds DM+1 to
every roll; GE careers add their own DMs.

7.2 The Cash column may be used three times in a life (CRB p46); a human of
the Glorious Empire once per career outside Slave (GE p57). Gambler 1+ is
DM+1 on Cash. Event DMs to one roll are spent when the player chooses.

7.3 Item benefits are chosen from the equipment lists within the book's
limits (CRB p47), or left to choose later. Each item shows the skill it is
used with and the Traveller's level in it; items the Traveller has the
skill for are listed first, best skill first, and the default (which an
NPC takes) is one of them. A Skill Augmentation (CRB p106) asks which skill
it gives DM+1 with, from the skills held (the default is the best of them;
rolled for a role, the job's), and is recorded as "Skill Augmentation
(Pilot)" so other programs can read it (`augmentedSkill()`); a Traveller can
have only one. It leaves the skill's level alone, so the level-4 limit of
creation (CRB p18) does not touch it. The sheet shows "aug +1" after the
characteristic DMs on each line of that skill. A repeated benefit gives the
book's alternative (another item or a skill level; armour trade-up; 25% more
of a ship's mortgage; TAS twice is 2 Ship Shares; a second Scout Ship rolls
again). A ship comes with 1D quirks (CRB p188).

7.4 Pension after five or more terms in a career that pays one (CRB p48).

## 8. The order of creation

8.1 Characteristics: six 2D rolls arranged freely, in order, or typed in;
species modifiers applied (minimum 1). GE Aslan also roll TER and a rite of
passage score; a GE human slave has SOC 0.

8.2 Background skills: EDU DM + 3 at level 0 (CRB p9).

8.3 Each term, in this order: anagathics (from the fourth term); education
or career; qualification (with DM-1 per previous career, age DMs, the
graduate's bonus, one-shot DMs; automatic after academy or by the career's
own rule; failing after an ageing crisis); basic training on entering a
career (all Service Skills at 0 for the first career, one for later ones;
Citizen, Drifter and Psion from the assignment table); a pre-career
commission for graduates; the skill roll (replaced by basic training in the
first career's first term when the setting says so, CRB p18); survival (twice
on anagathics, natural 2 fails); mishap or event; commission or advancement;
the term's benefit roll; four years; ageing from the fourth term.

8.3.1 **Career choices.** Each career offered shows its qualification check,
DM and chance of success. A career no roll could qualify for (a 12 plus
the best DM still short of the target, every assignment closed, or any
check after an ageing crisis) is shown but cannot be chosen, with the
reason. If that would leave nothing to choose, everything is offered and
the dice decide.

8.4 Advancement: success raises rank, gives the rank bonus and an extra skill
roll. A total no greater than terms served in the career ends it; a natural
12 forces the Traveller to stay. A Prisoner leaves when the advancement total
beats the parole threshold.

8.5 Leaving a career: voluntarily, ejected, forced (prison, the draft, an
event) or by changing to an assignment that counts as a new career. A
Traveller may not re-enter the career they just left (the Drifter excepted).
Failing qualification gives the draft (once) or the Drifter; in the Glorious
Empire an Aslan gets one more try at DM-1, then Landless One with SOC 0.

8.6 University and the academies (CRB pp16-17): entry, skills, pre-career
event, graduation and honours, and their benefits on entering a career.

8.7 Finishing: muster out of any current career; the group's skills package,
the player's share of it at level 1; up to two connection skills (none above
3, no Jack-of-all-Trades); psionic institute training if tested and willing;
debts paid out of cash.

## 9. Output

9.1 The sheet: name, noble title, species, age, homeworld, UPP,
characteristics and DMs, skills with the total against the cap, careers with
ranks and titles, finances, ships with mortgage and quirks, equipment,
associates, traits and wounds, goal, notes and history.

9.1.1 Beside each skill's level, the DM of the characteristic it is checked
with. The book has the referee choose that for each check (CRB p59), so the
sheet shows what the book's own example checks use: the characteristic they
use most, or each one tied for most ("EDU +0 / SOC +1"). The table, with its
sources, is `CHECK_STATS` in `src/rules/skills.ts`, read through
`checkStats()`. Jack-of-all-Trades and Profession have no examples, and the
Aslan skills Independence and Tolerance are not in the Core Rulebook, so these
show none.

9.2 Text, Markdown and (for a crowd) CSV exports; print turns the sheet light
and drops everything else. Print asks whether to include the history, term
by term, after the sheet, or to print the sheet alone (characteristics,
skills, careers, finances, gear and people); the last choice is offered
first next time.

## 10. The application

10.1 A landing in the style of the sibling applications; a setup form; the
conversation and sheet side by side; the finished screen with the
Cr10,000 starting equipment shop; quick NPCs and crowds; a rules browser over
the data.

10.1.1 The shop shows each item's skill (a weapon's or vehicle's skill, or
armour's "Requires Vacc Suit N") with the Traveller's level in it, and can
list only the items the Traveller has the skill for, their magazines with
them. Gear the lists give no skill is left out of that list. It sells what
14.6 adds to the lists too.

10.2 The session saves itself in the browser and can be resumed; a
`.traveller` file can be saved and opened.

## 11. Rulings and open questions

11.1 **Basic training and the first skill roll.** CRB p18 says basic training
is "instead of rolling for a skill". The setting defaults to that reading and
can be switched off.

11.2 **Rite of passage.** GE careers qualify on "Rite N+", which Aliens of
Charted Space Vol. 1 defines. Without that book the generator rolls 2D once
as the rite score and uses its characteristic DM. Clan, TER and Ancestral
Deeds tables are not modelled.

11.3 **Aslan Life Events.** GE points to The Trojan Reach's Aslan Life Events
table; the Core table is used.

11.4 **Mishap after an event.** When an event's failure sends the Traveller to
the Mishap table, the mishap ejects as a survival failure would, and the term
ends before advancement.

11.5 **Ageing crisis.** The care is always paid, as debt if need be, so the
Traveller lives; every later qualification fails. The crisis also ends the
current career at the end of that term, Prisoner included (released on
medical grounds), so a Traveller too frail to win parole is not held for
ever. Automatic answers then finish the Traveller.

11.6 **Equipment.** Weapons are not split into common and military in the
Core lists, so Gun and Weapon benefits offer every weapon within the limit.

11.7 **Death.** Core creation has no death. The only death is the Dog Soldier
mishap that offers it as a choice.

11.8 **A captain's skill.** The Crew Requirements table gives a captain no
skill. The crew roller takes Leadership, Tactics (naval), Broker or Admin,
or whichever one of them the user insists on. Tactics (naval) is the
speciality for commanding a ship in battle (CRB p72); Tactics (military)
is for ground forces, so it does not count.

## 12. Crews

12.1 **Posts.** `src/rules/crew.ts` holds the crew posts of HG pp23-24 (the
table CRB p182 gives in part): captain, pilot, small craft pilot, astrogator,
engineer, maintenance, gunner, sensor operator, steward, medic, administrator
and officer, plus the marine of CRB p154. Each names the skills that fill it
(any one will do), its monthly salary at skill 1, and the careers and
assignments that teach it. A post may offer narrower skills to insist on
instead: the marine can ask for one Gun Combat speciality, the gunner for
one Gunner speciality, the engineer for one Engineer speciality (life
support included, though the post otherwise wants j-drive, m-drive or
power), and the captain for one of Leadership, Tactics (naval), Broker or Admin. Such a post
can take more than one row, each with its own count, option and level, so
a crew can have, say, one j-drive and one power engineer.

12.2 **Salary** is the table's figure at level 1, half as much again for each
level above (HG p23). Below level 1 it is the table's figure.

12.1.1 **Posts from the High Guard ship sheets.** Scientist (Science, on a
laboratory ship, HG p61), Small craft crew (Pilot (small craft) or Gunner
(turret), for the craft and fighters a ship carries), and three posts for
one person doing two jobs: Pilot/Astrogator, Astrogator/Engineer and
Captain/Pilot. A two-job post needs both skills at the level asked for and
pays the higher of the two salaries. The crew table gives Scientist and
Small craft crew no salary: house rules pay a Scientist Cr4,000 (as a medic
or sensor operator) and Small craft crew Cr2,000 (as a gunner).

12.1.2 **Marines** are hired and paid on Gun Combat alone, a house rule of
2 January 2027: CRB p154 gives them a salary and no skill, and with Melee
counted too a good swordsman who was a poor shot was hired and paid as a good
marine. They still learn Melee and Heavy Weapons as their career gives them.
When it offers Heavy Weapons with a choice of speciality they take portable,
not vehicle or artillery; that steers the speciality only, and never has them
take Heavy Weapons over Gun Combat.

12.3 **Starting points.** The crew line of each Core ship (CRB pp190-216), or
any ship the Traveller Ship Designer comes with (12.8), can be loaded as the
counts.

12.4 **Filling a post.** An NPC is rolled by the ordinary rules (8) with an
answerer that makes the choices someone after the job would make: the
careers and assignments listed for the post, the skill tables and
specialities that hold its skill, staying in a career until the skill is at
the level asked for, then leaving after two to four terms, and never serving
more than seven. The dice are never touched. The first NPC at the level fills
the post; after 40 tries the best of them does, marked as short.

12.4.1 Each visit to the crew screen starts afresh (a Free Trader's crew,
any skill, level 1, no service); nothing is remembered between visits.

12.5 **Output.** The crew table shows each post's NPC, their level in the
post's skill, salary, careers and the other posts they could fill at level 1,
with the month's payroll. Any one post can be rerolled. CSV, Markdown and
text exports carry the post, skill and salary with each sheet.

12.6 **A service's crew.** A crew may be for one service: the Navy, Marines,
Scout Service, Army or Merchant, or in the Glorious Empire the Aslan Fleet
or Aslan Warriors. Every member must then end creation serving in it (their
last career is the service's), so holds its rank, which the crew table
shows. On a Navy or Fleet ship the Marine post comes from the Marines or
the Warriors. Captains and officers must be commissioned, or in the
Glorious Empire come from the Fleet Officer or Warrior Officer career. The
answerer steers into the service and keeps the NPC in it until the skill
and rank are there; serving matters more than skill level when the best of
40 NPCs has to be settled for.

12.6.1 **Once in, that's it.** A service crew member may have had careers
before joining, but once in the service nothing else follows: leaving it,
by choice or thrown out by a mishap, ends creation, with no return. The one
move allowed is on to another of the service's own careers not yet served
in, such as Aslan Fleet to Fleet Officer; an NPC who has any other career
after joining (a failed move, a forced term) is unfit and another is rolled.
A service crew member leaves creation one to three terms in (others two to
four) once the job and rank are theirs, and one who only qualified by
serving all seven terms is held back while up to ten more NPCs are tried,
the youngest qualified being taken. Navy crews average about 28 rather than
35. With the species left mixed, a service crew is drawn from those who
can serve: the Aslan services take Aslan only, not human slaves.

12.7 **A minimum rank.** Each row may ask for a lowest rank in the service,
on the post's own ladder: officer ranks (O1 to O6) for commissioned posts,
enlisted ranks for the rest, so an enlisted post asking for a rank is not
filled by an officer. The ranks are labelled with the service's own titles.

12.8 **Ships from the Traveller Ship Designer.** The designer's own engine
(its sheet() and its .ship reader) is bundled into `src/vendor` by
`scripts/vendor-ship-designer.mjs`, which also writes the crew of every ship
the designer comes with (its four High Guard fixtures and its catalogue)
into `src/rules/ship-designs.json`. A `.ship` file saved by the designer can
be opened on the crew screen: its crew comes from the same engine, so it
matches the designer's sheet exactly. Its crew roles map one to one onto the
posts; it has no marines, scientists or small craft crews of its own.

## 13. Importing from Foundry VTT

13.1 **What is read.** Open file accepts a character exported from Foundry
VTT's Mongoose Traveller 2e system (system id `mgt2e`; right-click an actor,
Export Data): a `traveller` or `npc` actor, bare or wrapped as `[actor]` or
`{actor}`, with `system` (or the older `data`). The layout followed is the
system's own `template.json` and actor code (Samuel Penn, MIT licence).

13.2 **A finished sheet.** The file holds the character, not how they were
made, so it opens on its own screen with no transcript: nothing to undo,
replay or finish. The sheet is editable, and Save writes a `.traveller` file
with the character in `traveller` and an `imported` marker, which opens back
on the same screen.

13.3 **Mapping.**
- Characteristics: each one's `value` (`current` is after damage). PSI only
  when above 0 or shown.
- Skills: only those with `trained` set (files from elsewhere that leave the
  flag out count a level of 0 or more). A skill's level is its `value`; with
  specialities, each speciality above 0 is held at its `value` and the skill
  at 0. Ids are matched to our names with spacing and case ignored, and the
  system's spellings `vetinary` and `linquistics` are corrected. A skill we
  do not have is kept under its label and listed.
- Careers: the `term` items in order. The career is the longest career name
  found in the term's text, the assignment any of its assignment names, and
  a rank title in brackets at the end sets the rank and whether it is an
  officer's. Consecutive terms in one career make one record. A career we do
  not know is kept under the name written.
- Associates: `associate` items, by relationship; gear: `item`, `weapon`,
  `armour`, `augment`, `software` and `cargo` items not destroyed, with TL,
  damage, range, protection, the weapon's skill and the cost.
- Species: matched by name; otherwise Aslan or Vargr if named, else human,
  with the original written in the notes. Cash, pension, medical debt and
  ship shares from `finance`; the biography into the notes.

## 14. TravellerOne crew, and editing a sheet

14.1 **A TravellerOne crew member.** Open file accepts a TravellerOne saved
game (`format: "travellerone-save"`), then asks which of the crew to bring
in. TravellerOne keeps its own record of each crew member, made from the
`.traveller` file they were hired from: UPP, skills, careers by id
(`navy (line) 3 terms`), what they mustered out with, the sheet as text and
the history. From those: characteristics from the UPP; skills as they are;
PSI, TER and the rite of passage from the sheet, since the UPP leaves them
out; careers with the ranks on the sheet's Careers line; cash, pension and TAS
from the mustering-out record (TravellerOne keeps it up to date), debt and
Clan Shares from the sheet; gear, ships with their quirks, associates,
traits, wounds, goal and notes; unhealed damage into the notes. It opens as
a finished sheet, as in 13.2.

14.2 **Ship shares spent on a ship.** TravellerOne counts ship benefits as
shares (a share to each MCr1 of the part owned) and spends the shares pooled
into a ship once she is paid off, sold or repossessed. When any were spent,
the ship benefits are dropped, Ship Shares is what is left, and a note says
how many went into which ship.

14.3 **What they would take if they left.** Worked out as TravellerOne works
it out, on the save's date, and kept in `traveller.pooled` as
`{credits, stake, ship, date, sent}` (`sent` is 14.6):
- `credits`: their units of the pooled account at what a unit is worth (the
  account divided by all the units, the ship's own included);
- `stake`: their shares in paid-off ships, the one flown and those laid up,
  at Cr1,000,000 each, but no more than the account holds after `credits`.
Cash is then what they hold outside the account: the mustering-out cash less
what they paid into it. The sheet shows both figures under Finances.
Leaving is TravellerOne's business: nothing here pays them out, and
TravellerOne ignores these figures when it loads the character back (it
updates a crew member of the same name in place and keeps its own accounts).

14.4 **Editing.** Any finished sheet can be edited: characteristics (0 to
20), age, skills (a level 0 to 9, removed, or added with a speciality, which
a skill with specialities needs above level 0) and money (cash, debt,
pension, Ship Shares). Changes take effect when a box is left. A Traveller
made here cannot replay hand changes from its transcript, so editing one
asks first and turns it into a fixed sheet as in 13.2, marked "edited by
hand", without Undo. An imported sheet is autosaved for Resume once it is edited.
While editing, each item of equipment has a remove button. Nothing is
refunded and characteristics are left as they are. Several of the same thing
are one line ("4 × Autopistol magazine"), and its buttons act on one of them.

14.5 **Buying while editing.** Editing also opens the equipment lists to buy
from (engine/buy.ts). The shop is the one in 10.1.1 with two differences.
The limit is the cash, not the Cr10,000 allowance, and Max TL starts at the
highest TL in the lists. Augments are fitted as they are bought:
- An augment whose line changes a characteristic changes it ("STR +2",
  "STR +1, DEX +1, END -1"), and may take it above the species maximum
  (CRB p106). Psi-taps raise PSI to 10 at most. A characteristic the
  Traveller lacks (PSI never tested) is left alone, and an augment that
  would change nothing is greyed.
- A higher level of a characteristic augment replaces the lower one fitted,
  adding the difference, and costs its full price. The same or a lower level
  is greyed. The other augments of this kind (Muscular Bridging, Genetic
  Microgravity Adaption, Psi-taps) can be fitted once.
- A Skill Augmentation asks for its skill, one only (7.3).
- An Expert program asks for the skill it is for, held or not (CRB p111; the
  Catalogue's list, CSC p70, with Diplomat and Streetwise), and is recorded as
  "Expert/2 (Medic)" so that TravellerOne can run it in their jack
  (rules/expert.ts). Expert/1 for a physical skill is offered to a Traveller
  with a neural jack, or a wafer jack and a neural link (CSC p60).
- Other gear and augments can be bought as often as wanted.
Return refunds the price, takes the item off, undoes what it did to
characteristics and puts back a lower level it replaced. A Return button
sits beside the Buy button of each item bought, and the purchases are
listed above the items, in both shops. Return is there while the sheet
stays open; after that, bought gear is ordinary equipment.
Anything else the lists have a price for sells for half of it, rounded down
(CRB p97), by a Sell button on the sheet: whatever the Traveller came with,
and earlier purchases. Augments do not sell. What is sold or removed is
listed in the shop with Undo while the sheet stays open; a sale cannot be
undone once the money is spent, nor an augment put back when another has
taken its place.
No augment in the lists that changes a characteristic costs less than
Cr10,000, so the starting allowance never buys one.

14.6 **Kit to and from TravellerOne.** Both shops sell everything on foot that
TravellerOne sells, under the same names and at the same prices, so what is
bought in either is known in the other. Beyond the equipment lists that is
(`SHOP_ITEMS` in rules/equipment.ts):
- a magazine for each weapon with a price for one in its line ("Mag 15
  (Cr10)"), named "Autopistol magazine". A grenade launcher's is a load of
  frag grenades. Vehicle weapons have none;
- the gear a ship's licence calls for (CSC p10): Emergency Softsuit, Survival
  Kit (TL5 and TL10), Bulkhead Patches, Iris Valve Opener and Portable
  Airlock.
These are not in `ITEMS`, which mustering out picks from, so NPCs rolled from
a seed come out as they did.
A possession is known by its name, whatever its source, which is how one
brought in gets its Sell price.
`traveller.pooled.sent` is `{id, name, cash, possessions}`: the name, the cash
and the possessions (as TravellerOne writes them, "name (detail)") that a crew
member came with, and an id made afresh each time one is brought in. Nothing
here changes it. It lets TravellerOne take the difference between `sent` and the
sheet as what was bought, sold and spent here, leaving alone what happened
aboard in the meantime, and tell by the id what it has taken already. Files
from before `sent` have `pooled` without it.
TravellerOne puts the gear of the dead in the ship's locker, but a save does
not say what went, so a dead crew member comes in as recorded, with a warning.
