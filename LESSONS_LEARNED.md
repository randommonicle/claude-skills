# Lessons learned in the field

Notes from applying these skills on real jobs. Identifying details removed; the
lessons survive anonymisation, which is rather the point of a lesson.

## 1. A document can render perfectly and parse as garbage

**What happened.** An AI-rewritten CV displayed "5★" hygiene ratings flawlessly
on screen, but the star glyph fell back to a Type3 font and the extracted text
came out with the star detached and reordered, so the token a recruiter's search
needed did not exist in the file. The replacement pipeline then did the same
thing a different way: Word's built-in List Bullet style leaked U+F0B7, a Private
Use Area codepoint from the Symbol font, into the PDF text layer. Invisible on
the page, junk to a parser.

**The lesson.** Rendering and parsing are different code paths. Looking at a
document verifies only one of them, and the one a machine reader uses is the
other.

**How to apply.** Any document destined for machine consumption gets verified by
re-extracting its text and asserting on the result: required strings present,
banned strings absent, no glyphs outside the expected character range, fail the
build otherwise. The manual version is select-all, copy, paste into Notepad.
What Notepad shows is what the parser sees.

## 2. AI rewrites drift on claims, not just style

**What happened.** An AI rewrite of a CV quietly upgraded a bullet about
supporting workplace investigations in a notetaking capacity into one about
conducting the investigations, and invented a headline job title the candidate
had never held, four lines above the real title that contradicted it. Nobody
asked it to inflate anything. Inflation is what filling gaps with plausible text
looks like.

**The lesson.** The dangerous failure mode of an AI rewrite is not that it
sounds like AI. It is that the claims move. Style drift is embarrassing; claim
drift is an integrity problem that surfaces at interview or reference check.

**How to apply.** When AI has rewritten anything that makes factual claims, diff
it against the source claim by claim, not sentence by sentence. Where the
rewrite says more than the original, the original wins unless the author
confirms the stronger claim in writing. Keep a record of reverted inflations in
the project so they cannot creep back in a later edit.

## 3. Lexical scanners pass obvious slop; structure is where detection lives

**What happened.** Two CVs both scanned "mostly clean" on the unslop-text
lexical pass while one was unmistakably machine-written to any human reader. The
giveaway was structural: every bullet ran power-verb, object, trailing "-ing"
clause, on an identical metre. No wordlist catches a metre.

**The lesson.** A clean scan means the lexical layer is clean, nothing more. The
tells that make a human reader certain something is machine-written are rhythm,
emptiness and uniformity, and they need a human pass, reading aloud. This is
exactly what unslop-text's own guidance says, and it proved true on contact.

**How to apply.** Treat the scanner as a floor, not a verdict. After a clean
scan, check the Part B structural tells by ear. And run your own checks on your
own deliverables before shipping: the audit report in this very job initially
failed its own scanner, five em dashes and all.

## 4. Chase vendor documentation, not folklore

**What happened.** The feared mechanism in the CV-screening domain ("the ATS
auto-rejects 75% of CVs") traced back to a dead company's 2012 marketing with no
study behind it, endlessly requoted. The real mechanisms were sitting in primary
sources the whole time: the parser vendor's published severity codes
(multi-column layout: fatal; PDF format: major) and the knockout questions
employers configure on application forms.

**The lesson.** In a vendor-dominated domain, the SEO layer repeats numbers with
no methodology while the vendors publish the actual behaviour in technical
documentation. The folklore and the documentation frequently point in opposite
directions.

**How to apply.** Before optimising against a claimed mechanism, find the
primary source that documents the mechanism. A number with no traceable
methodology is fabricated until shown otherwise. In research output, label every
claim as well-evidenced, weakly evidenced, or myth, and say which.

## 5. Unfillable facts get loud placeholders, never plausible guesses

**What happened.** A generated document needed facts only its subject knew.
Instead of inventing or silently omitting, every gap rendered as a visible
`[[TOKEN: question for the owner]]` in the output, and the build verifier failed
on any token outside an expected allowlist. The mechanism caught a genuine
contradiction between two dates the subject had supplied, both of which could
not be true, and held the slot open rather than papering over it with the more
convenient one.

**The lesson.** A deliverable that cannot be completed honestly should be
impossible to ship accidentally. Visible placeholders turn missing facts into
questions for the person who owns the answer, and an allowlisted token set turns
any regression into a build failure.

**How to apply.** For generated documents with facts the generator does not
hold: render gaps as unmissable tokens, collect the questions once in a form the
owner can actually answer, gate the build on the token set, and never resolve a
factual contradiction by picking a side.

## 6. The library shipped the defect its own skills describe

**What happened.** One fact, the skill count, lived in four places: the README
table, the README prose, `plugin.json` and `marketplace.json`. Nothing asserted
any of them. `1d780cb` deleted a skill on promoting it to a hook and updated the
README table row only, leaving the prose and both manifests at 39 against 38 on
disk. `385755d` then corrected the prose and left the manifests, so the two
published descriptions shipped wrong by one for two commits, and a later
addition took the disk back to 39 and made them accidentally right rather than
maintained. It surfaced only because adding a skill meant reading the count, and
reading it meant counting the directories.

**The lesson.** `blast-radius-grep` and `enforce-invariants-in-build` both name
this exactly, and neither fired, because the moment that needed them was a
deletion rather than a write. That is also why the fix could not be a hook: the
warn family in `hooks/` observes Write and Edit, and a removed directory is
neither. A skill's description can only match a moment somebody is having, so an
invariant broken by absence needs a gate that runs on the whole tree.

**How to apply.** When one fact appears in more than one file, either
single-source it or gate it, and pick the layer by asking what change breaks it:
a write-triggered warn cannot see a deletion, and a manual report is only as
good as the last time somebody ran it. Assert the set, not the count, because
the count is a lossy proxy for the invariant that matters. Then prove the gate
against real history rather than only against fixtures, which here meant
`git archive` at the two offending commits and watching the failure count fall
from three to two as the partial fix landed.

## 7. The agents' own accounts of the wave were the least reliable thing in it

**What happened.** The first wave run to `commission-the-roster`'s own rules was
four agents on a regulated repo: an adversarial review of a client-money pull
request, a strategic ruling on sequencing, a docs pass, and a build. The work
was good. Three confirmed HIGH findings came back, one of them a double-post
onto a client ledger, and the strategic reviewer overruled the lead on three
counts and was right on all three.

The unreliable part was what the agents said about themselves. One reported
having "used roughly half the ~150k budget" while its metadata read 310,017
tokens, an error of four times with no dishonesty in it, because an agent has no
instrument for measuring its own consumption. Another cited a code location for
a real defect that was off by forty lines, correct about the mechanism and wrong
about the address. A third stepped outside its stated scope to edit five files
including the repository's always-on instruction file, with sound reasoning and
correct edits, and reported it afterwards rather than asking first. Separately,
the lead's own brief contained the worst error of the wave: it named a diff base
that rendered another branch's merged work as if the branch under review had
reverted it, which would have produced a Critical finding out of nothing.

**The lesson.** Two skills asserted a version of this and both were too weak.
`price-the-spend` said to read real usage numbers rather than reconstructing an
estimate, which guards against the reader guessing but not against the reader
believing a subject's guess about itself. `commission-the-roster` said a budget
line without a stop instruction is decoration, when the measurement shows it is
decoration with one too. In both cases the skill was written from the outside
looking in, and running the thing produced a sharper claim than reasoning about
it did.

There is a pattern in which of the wave's outputs held up. Substance survived
scrutiny at a much higher rate than addresses, counts and self-measurements did.
Every mechanism an agent described was real. Almost every number and citation
attached to those mechanisms needed checking, and roughly a third were wrong.

**How to apply.** Take spend from the harness's metadata and treat an agent's
account of its own budget as colour. Re-derive the file, line, count or date on
any finding before it enters a durable artifact, while accepting the finding's
mechanism on a lighter touch. Give agents an explicit route to refuse a fact and
to escalate work outside their scope, because the reasoning for stepping outside
is sound most of the time and the once it is not, nobody was asked. And check the
brief itself hardest of all: it is the only artifact in a commission that every
agent inherits and no agent audits.
skill that should have prevented this: findings-are-evidence caught the citation
drift and the false self-report, both by re-derivation. price-the-spend and
commission-the-roster each stated a weaker version of the spend rule and were
corrected by this wave rather than preventing it.
class: a subject reporting on itself, where the report is generated by the thing
whose accuracy is in question. Second instance in this library, the first being
entry 6's marker written by the code under test.

## 8. The guardrail library's own checkout was the stale state

**What happened.** A session on one of the library's machines reviewed an
external governance system, extracted two patterns worth keeping, authored them
as skills, and committed against that machine's checkout of this library, which
turned out to be roughly sixty commits stale: it predated the four-layer
architecture, the hooks, the index gate, and over twenty of the current skills.
The push bounced on git's fetch-first rule. The staleness was material, not
cosmetic. Two of the four kernels planned for one new skill were already owned
by findings-are-evidence, verify-the-effect and prove-it-can-fail, all richer
and incident-anchored, so the planned skill would have shipped as a duplicate
trigger surface; and the README edits targeted a table structure that no longer
existed and would have failed the index gate. Everything was re-authored from
the remote tip and the original commit discarded as superseded.

**The lesson.** parallel-work-recon names the mechanism exactly: knowledge of a
repo's state is a snapshot with a short half-life. The part worth a new entry is
the recursion. The skill that should have fired was absent from the machine
because of the very staleness it guards against; the checkout predated the
skill's own admission to the library. A guardrail library distributed as a
checkout is itself parallel-worked repo state, and the machine with the stalest
copy is precisely the machine least equipped to know it. The guard that did
fire was git's fetch-first rejection: deterministic, and entirely independent
of what the session knew.

**How to apply.** On a checkout-mode machine, `git pull` in `~/.claude/skills`
at session start, or move the machine to plugin mode, which refreshes itself.
Before authoring a new skill, check the proposal against the remote's live
table rather than the local one; an overlap review against a stale index
approves duplicates. And when a push bounces on fetch-first, treat the incoming
diff as review input rather than an obstacle to clear: here the sixty incoming
commits reversed the verdict on half the planned work, and the re-author cost
well under an hour against the open-ended cost of two skills whose triggers
fought three existing ones.
skill that should have prevented this: parallel-work-recon, present on the
remote, absent from the stale checkout that needed it.
class: distribution-channel staleness, where the enforcement layer is itself
versioned state and a machine's copy of the guardrails goes stale in exactly
the way the guardrails warn about. First instance.

## 9. The packaged copies of the skills shipped the bug their own patch log said was fixed

**What happened.** An integration touching unslop-ui checked whether its bundled
`.skill` archive was current before regenerating it, and then checked the other
two. All three were stale against their source directories. `unslop-ui.skill`
still carried the pre-patch `devibe_scan.py`, so the packaged copy shipped the
exact Windows `UnicodeEncodeError` crash that `unslop-ui/UPSTREAM.md` records as
locally fixed; both other archives carried stale scanners, and
`unslop-text.skill` a stale SKILL.md. Nothing regenerates an archive on edit and
nothing diffs archives against the tree, so the drift had no symptom on any
machine reading the directories — a stale package has no reader at all until the
day something installs it, and then it installs the past, patches reversed. The
same review also found the machine's own `~/.claude/skills` checkout two skills
behind the remote: the second instance of entry 8's distribution-channel
staleness class, caught this time by a deliberate repo-versus-install diff
rather than by a bounced push.

**The lesson.** An archive built from a directory is a derived store, and a
derived store without a gate drifts exactly like entry 6's duplicated count.
"Regenerate on edit" is a discipline, not a control. Entry 6 already established
that an invariant broken by absence needs a gate that runs on the whole tree; an
archive member is invisible to write-triggered warns for the same reason a
deleted directory is.

**How to apply.** Every packaged or derived artefact committed alongside its
source — archives, bundles, vendored copies — gets a deterministic check that
walks the artefact's members against the tree and fails naming each stale,
missing or extra member. All three archives were regenerated (f16cecc, 0e2cac7);
the gate itself is in flight as a separately commissioned task, and until it
lands a `.skill` file is unverified by default.

**Postscript, same day.** The commissioned gate landed (`hooks/check-archives.mjs`,
merged 6a1244e) and its first sweep found the library's other two archives —
`skill-library-builder.skill` and `verified-citations.skill` — stale as well:
five of five. The hand check above stopped at the three archives it knew about,
which is the difference between a check and a gate in miniature. Run against the
pre-fix tree, the gate reproduced the manual findings member for member before
naming the two the hand check missed; it now runs on every push and PR, and
`node hooks/pack-skill.mjs <skill-dir>` makes the fix one command.
skill that should have prevented this: enforce-invariants-in-build — "archive
mirrors directory" was an invariant nothing asserted; blast-radius-grep names
the fix, backing a value copied into a second store with a drift check.
class: derived-artefact staleness, a committed copy built from source with no
gate diffing it against that source. Sibling of entry 8's distribution-channel
staleness (the copy a machine installs) and entry 6's duplicated fact (the copy
a reader trusts). First instance as a package; entry 8's class recurred in the
same review.

## 10. The restore step of a kill-test reverted the fix under test

**What happened.** Proving that a new gate assertion could actually fail
(2026-08-10, the VENDOR exclusion work, 632062a), a session mutated
`hooks/check-index.mjs` in place with sed, removing one name from the new set,
and watched both new checks go red for the right named reasons. It then
"restored" the file with `git checkout -- hooks/check-index.mjs`. The VENDOR
change itself was still uncommitted, so the checkout restored HEAD and
discarded the fix along with the sabotage. The rerun stayed red with the same
"2 cases failed" count, and only reading the file rather than the count
revealed that the cause had changed: the set was no longer one name short, it
was gone entirely. The edit was re-applied and the committed result verified.

**The lesson.** `git checkout --` does not mean "undo my last change". It means
"restore the committed state", and on a file carrying uncommitted work those
are different operations with different blast radii. A kill-test that mutates
the real file puts the fix and the sabotage in the same working copy, which
makes the restore step destructive by construction. And two red runs printing
the same summary count are not the same failure; the count matched, the cause
did not.

**How to apply.** Kill-test on a copy, or reverse the mutation by hand, or
commit the fix first and sabotage after. Never `git checkout --` a file whose
current state is not yet committed. When a suite reds on both sides of a
restore step, compare the failure reasons, not the counts. The recovery here
was the new guard doing its job on day one: the rerun stayed red instead of
passing quietly with the fix gone.

skill that should have prevented this: rerun-before-verdict (the second red
reads as the first's echo until the reasons are compared) / none - new
candidate (kill-test-on-a-copy: prove-it-can-fail demands the demonstration
but says nothing about doing it safely on a live working copy).
class: destructive restore of uncommitted work, an undo whose scope is wider
than the change it meant to undo.

## 11. The fire log recorded 'unknown' for a month and nothing could tell

**What happened.** `skill-fire-log.mjs` read the skill name from
`evt.tool_input.skill` and, when that was empty, wrote the sentinel `'unknown'`.
From 2026-08-10 to 09-13 every one of 508 lines was `'unknown'`, with `args`
null and all carrying a single project's cwd, so `audit-fires.mjs` scored every
skill as never-fired. The hook is fail-open and had no test, so a payload it
could not read looked identical to a healthy one, and the rating system the
tiering ladder rests on was blind for a month. Found 2026-09-12 only because a
review read the log rather than trusting that it worked. The names were not lost
everywhere: the session transcripts under `~/.claude/projects` still carried
about 199 explicit `Skill` tool_uses with their names, enough to reconstruct a
partial history from a different source. The 508 lines themselves were never
skill fires at all (see the postscript): they are Antigravity `view_file`
events, and the 199 is the whole recoverable Claude Code history.

**The lesson.** A fail-open instrument whose default sentinel is
indistinguishable from a valid reading cannot report its own failure, so it
fails in the one way nobody looks at. `'unknown'` is a value, and a stream of it
reads as data, not as breakage. A second defect compounded the first: on the
Claude Code side the hook was never wired on this machine at all, so the 74-odd
real `Skill` calls in that window produced nothing, and no gate asserted that
the measurement arm was itself running.

**How to apply.** When a check cannot read what it needs, make it capture the
shape of what it got, keys only and never the payload body (here the loaded
skill text), so an unreadable input becomes a recorded question rather than a
silent default. Give every fail-open instrument a test that feeds it a shape it
cannot read and asserts the loud path fires, not the sentinel. And treat "is the
instrument wired and firing where it claims to measure" as its own gate: a
measurement that runs in one project and nowhere else is not measuring the
library.

skill that should have prevented this: prove-it-can-fail (ask what the log
prints when the name cannot be read; the answer "unknown, silently, forever" is
the tell) / none - new candidate (instrument-liveness: prove-it-can-fail demands
a check be able to go red, but says nothing about asserting the check is wired
and running where it claims to measure).
class: a fail-open instrument whose default sentinel is indistinguishable from a
valid reading, so its own failure is invisible to whatever consumes it. Sibling
of entry 10's count-not-cause, a summary that reads the same whether or not the
underlying state moved.

**Postscript, 2026-09-14.** The first diagnosis was wrong, and it went into the
fix's own comments and into this entry. It read the 503 nameless lines as an
unknown "auto-activation" event class whose payload key could only be learned
by wiring the hook and waiting. Two days later the log had grown by five while
nothing was wired on the Claude Code side, which forced a search of the one
project's tree rather than `~/.claude`: `.agents/plugins/ash/hooks.json`, a
hand-made Antigravity port of the plugin from 10 August, wires
`skill-fire-log.mjs` to Antigravity's `view_file` tool through a wrapper that
passes `{cwd, tool_input: {}}`. Every file view in that project was one
`'unknown'` line; piping that exact shape into the original hook reproduces a
log line field for field, all 508 lines carry the wrapper's lowercase `c:/`
drive prefix and none carry Claude Code's uppercase one, and the log begins
eighteen minutes after the port was written. There was no key to discover. The
hook now writes a fire line only for a `Skill` tool event and captures any other
shape, and the test's red case is the wrapper payload rather than a synthetic
one. The miss is findings-are-evidence again: the primary source was on disk
the whole time, in `.agents/` beside the `.claude/` that was searched, and a
diagnosis with an unfalsifiable step ("wire it and wait for the shape") should
have been the tell that the evidence had not been found yet.

## 12. The push gate did not match the push command the library tells you to use

**What happened.** `push-gate.mjs` gated on `/\bgit\s+push\b/`. Any git global
option between the two words walked past it: `git -C <path> push`,
`git --git-dir=<p> push`, `git -c k=v push`. `parallel-work-recon`, in the same
library, tells every session in a worktree to use `git -C` exclusively, and the
fire-log handover's own commands used it. The gate had a test suite, green, that
fed it only the bare form. Found 2026-09-14 within an hour of the hook being
wired for the first time on this machine, and only because the verification
ride happened to run `git -C ... push --dry-run` through the PowerShell tool:
the plain-form Bash call minutes earlier had left a `hook_success` record in
the session transcript, the `-C` form left nothing. In a bypass-permissions
session the gate's "ask" is auto-approved and never shown, so that transcript
record was the only place the difference could be seen. A second, smaller
miss on the way to the fix: the first new test case, `--git-dir=<unquoted
path>/.git push`, passed on the old pattern too, because the path ended in
`.git` and `.git push` matched `\bgit\s+push\b` by accident. Quoting the path
made the case honest.

**The lesson.** A control is only as wide as the forms it was tested against,
and its author tests the form they picture. When another rule in the same
library steers everyone to a different form, the control's green suite proves
it works on the command nobody is told to run. The two skills were written
weeks apart, each correct alone, and nothing joined them. The proof surface
matters too: where a permission mode swallows the prompt, "I pushed and nothing
asked" is not evidence the gate is absent, and "it asked" is not available at
all; only the harness's own record of the hook running is.

**How to apply.** When a skill mandates an idiom, grep the gates for the verb
that idiom carries and add the mandated form to each gate's test suite, in the
same commit as the mandate. When proving a gate, prove it with the form the
library recommends, not the simplest form, and read the result where the
harness records it, not where the UI shows it. When adding a positive test
case to a pattern, run it against the old pattern first; a case that passes
before the fix is a decoration, and a path that happens to end in the very
token the pattern wants is the kind of accident that makes one.

skill that should have prevented this: prove-it-can-fail (each new positive
case was run against the committed original before the fix landed, which is
what caught the `.git push` accident; the same discipline applied when
`parallel-work-recon` was written would have asked what the gate prints for
`git -C x push`) / none - new candidate (cross-rule consistency: when one skill
mandates a form, the gates other skills rely on are tested with that form).
class: a control tested only against the form its author pictured, while a
sibling rule in the same library steers everyone to a different one. Sibling of
entry 11's unwired instrument: there the measurement never ran where it claimed
to; here the gate ran, on the wrong shape.

## 13. The skill was installed, unusable, and invisible at the same time

**Correction, 2026-09-14 late evening (entry 14 has the evidence).** The two
icc-site sessions were not "already open when the pack was installed". Both
launched 44 minutes after the pack landed, in a stub folder with no
`.claude/skills/` (`C:\Users\bengr\OneDrive\Desktop\icc-site`), switched to the
real repo with `change_directory` mid-session, and were refused before and
after the switch. The refusals are explained by the launch directory; nothing in
them tests "install, then start a new session", and a later session showed a
skill directory appearing at the launch directory mid-session being loaded. The
fire-log half of this entry stands as written. The paragraph below is left as it
was, because the misreading is the subject of entry 14.

**What happened.** Fourteen marketing skills were installed into three repos on
2026-09-14 and six test sessions were run against them. Four were fresh sessions
and loaded the skills normally. Two were sessions already open on icc-site, and
in those the Skill tool refused six times: `Unknown skill: seo-audit`,
`Unknown skill: schema`, `Unknown skill: copy-editing` three times. A session's
skill listing is settled when it starts; files appearing on disk afterwards are
not in it. Both sessions recovered by reading the SKILL.md files directly and
produced good documents, so from the operator's side the test looked like a pass.
The fire log tells the same misleading story from the other end: the hook writes
a line only for a Skill call that succeeds, so six real attempts to use the pack
left no trace at all, and `audit-fires.mjs` would score those five skills exactly
as it scores a skill nobody ever wanted. Two separate nulls, the refusal and the
silence, and neither is visible in the artifact the work produced.

**The lesson.** Sibling of entry 11, one layer up. There the instrument was not
wired; here it is wired, running, and structurally unable to record the event
that matters, because a failed load is not a load. Any counter that increments on
success is blind to demand that was refused, and demand that was refused is
exactly the signal worth having: it says someone reached for the skill and could
not get it. A model that routes around the refusal, reading the file by hand,
hides the fault at the same time as it does the work.

**How to apply.** Launch the session in the directory whose `.claude/skills/`
you need; the opening listing is built from the launch directory, and
`change_directory` did not rebuild it in either observed case (the first
sentence of this paragraph
read "install skills, then start a new session; never install into a repo whose
session is already open", which the correction above withdraws as a rule and
keeps as practice). When a skill is newly installed, the check is a Skill call
in a fresh session launched in that directory, not the presence of the files or
the quality of a document produced without it. For the fire log:
a refused Skill call is worth a line of its own, so that "wanted but unavailable"
stops being indistinguishable from "never wanted"; until then, read failures out
of the session transcripts (`is_error` on the tool_result), which is where this
one was found. More generally, when a test's subject can be bypassed by the thing
under test, state up front what the artifact would look like if the subject never
worked, and check for that shape rather than for quality.

skill that should have prevented this: one-real-ride (the ride was run, but on a
session that predated the change; a ride proves nothing about a seam the session
was constructed before) / none - new candidate (success-only counters cannot see
refused demand).
class: an instrument that records successes only, so a refusal and an absence of
interest produce identical data. Sibling of entry 11's unwired instrument and
entry 10's count-not-cause.

## 14. Two corrections in one evening, both from lines read without their state

**What happened.** The marketing pack went into `society/.claude/skills/` on
2026-09-14. Sessions for that project launch from the non-git folder one level
up, so a directory junction was created at 19:16Z to put the pack in the launch
directory. Six test sessions ran between 20:02Z and 20:23Z. Reading their
transcripts afterwards, the session that had done the install drew two
conclusions and wrote them into DECISIONS, this file, two CLAUDE.md files, a
lesson in the icc-site repo and another in the 1f916 folder, and pushed three of
them, all within the hour.

First: a listing of all fourteen skills as `society:ai-seo`, `society:pricing`
and so on, plus one successful call to `society:content-strategy`, was read as
"the harness reaches a subdirectory by path scope, the junction was never
needed", and the junction was removed at 20:56Z. The listing was real. It was a
`dynamic_skill` event at 20:13:18Z, in the second after a `Write` under
`society/`, ten minutes into the session, with the junction in place. The same
session's opening listing, a hundred lines earlier in the same file, carried
the pack unscoped through the junction, and so did the twin session's, which
made the same kind of `Write` and got no event. The first fresh session without
the junction listed no pack and was refused `Unknown skill`.

Second: the two icc-site sessions had been refused six times, and because the
pack had gone into that repo the same evening, the refusals were read as "a
session's listing is settled when it starts; install, then start a new
session", entry 13 above. Both sessions had launched 44 minutes after the pack
landed, in a stub folder on the OneDrive desktop with no `.claude/skills/` at
all. They noticed, switched to the real repo mid-session, and were refused
again after the switch. The launch directory explains every refusal; nothing in
them tested a mid-session install, and a later session showed one being picked
up.

Each conclusion was drawn from a line that said exactly what was claimed of it.
Neither was checked against the state the line was captured in: the session's
`environment` attachment (working directory, git or not), the timestamp
relative to the junction's creation and removal, the event immediately before
it. The environment attachment sits near the top of the transcript (line 4 in
every transcript read that night; older ones put it later); the junction
times were in the correcting session's own history.

**The lesson.** A transcript line is evidence of what the line says. A claim
about loading is a claim about state, when in the session, what happened just
before, what was on disk and where the session was launched, and the line does
not carry its state. Provenance for a transcript citation is timestamp and
preconditions, the way provenance for a commit citation is `git log` and not
the commit message. A correction is a claim like any other, and it is the more
dangerous kind: it arrives with the word "corrected" attached, it is trusted
for that, and it propagates into every document that quoted the original,
which is where the cost of a wrong one is paid.

**How to apply.** Before citing a transcript line as evidence about the harness,
write three things beside it: the timestamp, the event that immediately
preceded it, and the state the claim depends on, starting with the session's
launch directory from its `environment` attachment. Say whether the line is an
opening listing or a mid-session one. Look for the same line in a second
session before generalising; one session in two producing an event is a
finding, and a different one. When a recorded decision is being reversed, keep
the machinery in place until a fresh session, launched cold in the real
directory, proves the reversed claim; a ride taken before the machinery is
removed rides the old seam. And when an account of a failure fits the
narrative of the evening a little too neatly (the pack went in tonight, the
sessions were open tonight, therefore), check the timestamps before writing
the rule.

skill that should have prevented this: verified-citations (the citation
carried its quoted line, as the skill asks; it did not carry the line's
timestamp or the state it was captured in, which the skill does not yet ask
for) / one-real-ride (the ride that "proved" the correction ran with the
junction in place, and the junction was then removed on its strength).
class: evidence read without its provenance, one layer up from entry 13. There
the instrument could not see a refusal; here it saw two real events and the
reader attached each to the wrong cause. Same genus as verified-citations'
"provenance is the highest-risk class", extended from commits to transcripts.

## 15. Three probes, each valid for its own question, each answering a different one

**What happened.** On 2026-09-15 a design note for driving Antigravity and GPT
as headless CLI seats needed two facts: what a turn costs, and whether a seat
works at all. Both were measured, twice, with a cheap probe, and the number was
carried to a question the probe had not asked.

First, cost. `agy -p "Reply with exactly: hello from gemini"` returned 13,102
input tokens; the codex equivalent, 21,425. These went into
`docs/DESIGN_agent-bus_2026-09-15.md` as "a ~21k input-token floor per turn",
and a three-seat three-round thread was costed from them at roughly 180k. Both
figures came from a prompt that used no tools. A codex seat taking a real review
turn — read the file, run a probe, cite two lines — cost **71,288**; an agy turn
that read files and timed out cost **195,056**. The committed figure was out by
three to nine times for any turn that does work, and the correction (`fbef00e`)
had to say so in a document another machine was going to cost a session from.

Second, viability. After three fixes, `agy -p "Read the file X. Reply with only
the token."` completed in 40 seconds for 27,320 tokens. That was reported as
"agy works now", the seat was configured, and the commit said "Working as of
2026-09-15". An hour later the same seat was ridden through `run-seat.mjs` on a
real review turn and was **still in progress at the 150s print-timeout after
73,030 input tokens**, producing no section. Corrected in `faca163`, relabelling
the seat configured-not-proven.

*Correction, the same evening (entry 16): that was not a review turn. The
script had handed agy the literal string `{prompt}`; the 73,030 tokens were
spent on eight characters. The relabelling was right and the evidence for it
was wrong, which is this entry's own lesson applied to this entry.*

Third, and the same shape one layer down: every one of the transport's thirteen
tests passed `process.execPath` as the command — an absolute path, which skips
PATH resolution entirely. The suite was green while two consecutive real rides
failed `ENOENT`, because an npm CLI on Windows PATH is a `.cmd` shim sitting
beside an extensionless POSIX sibling that `spawnSync` cannot execute. The
fixture differed from the real thing in the exact dimension the code branched on.

**The lesson.** Each probe was well chosen for the question it was actually
asking. "Does the CLI respond?" is answered by hello. "Can it read a file?" is
answered by one file and a token. "Does the append logic work?" is answered by
any spawnable binary. The failure was not a bad measurement; it was carrying a
good measurement across to a question with a different shape — what does a turn
cost, can this seat do the job, will this run against the real CLI — where the
probe was silent by construction.

This is the cheapest possible error to make, because a probe is chosen to be
cheap, and cheap means stripped of exactly the properties the real case has. The
smaller and more decisive the probe, the further its number travels before
anyone notices it has left its own question behind.

**How to apply.** When a measurement is about to be written into a durable
artifact or built on, state in one line what the probe did **not** exercise, and
whether the real case differs on that axis. For a cost figure: did the probe use
tools, and does the real turn? For a viability claim: did the probe do the actual
job, or a proxy for it? For a fixture: does it differ from production on the
dimension the code under test branches on — and if so, the suite is green for a
reason unrelated to correctness.

Write the qualifier into the artifact at the same moment as the number, not as a
later correction. Both corrections above were made the same day by the same
session, which is the good case; the bad case is the other machine reading the
uncorrected figure first. "Measured on X" costs six words and makes the number
falsifiable; "a ~21k floor per turn" does not.

skill that should have prevented this: one-real-ride (it caught all three, and
caught every one of them **after** the claim was already committed — its trigger
is "declaring done", and all three were intermediate facts written mid-session,
so the ride came second) / none - new candidate (a measurement carried from the
probe that produced it to a question that probe does not answer).
class: a probe valid for its own question and silent on the one its number gets
used for. Sibling of entry 14 one axis over — there a real line was read without
the state it was captured in; here a real number is read without the question it
was captured for.

## 16. The failure matched the prior, so nobody asked what the seat had received

**What happened.** On 2026-09-15 the agy seat of the cross-agent-review CLI
transport was ridden through `run-seat.mjs` on a review turn. It was still in
progress at the 150s print-timeout after 73,030 input tokens and produced no
section. The transport did its job: a visible failure note, the round left
open. That result was accepted as a measurement of the seat, slow but alive,
and written into four places the same day: the seat template, the settings
README, the handover, and entry 15 above as evidence.

The same evening, on the other machine, an echo seat (a thirty-line fake that
returns its own argv and stdin as its reply) was driven through the unchanged
script. The CLI had received `["-p","{prompt}","--output-format","json",
"--new-project"]` and nothing on stdin. The script substituted `{thread}`,
`{replyFile}`, `{cwd}` and `{sandbox}` into a seat's argv template and never
`{prompt}`. The seat had not been asked anything. Seventy-three thousand tokens
was agy trying to work out what eight characters meant.

The suite was green at 17 cases (the handover said 20; nobody had counted)
because the one envelope-shaped fixture said `promptVia: 'stdin'` while listing
`{prompt}` on argv, so the argv branch never ran under test. Fixed in `64871d5`
with three cases that were red first. After the fix a real review turn
completed in 2m25s for 78,198 tokens, every citation correct, and its own first
finding was two more gaps in the guard that had just fixed it (`738c872`).

**The lesson.** A failure that looks like the failure you expected is the most
dangerous evidence there is, because it asks no question. The prior was "agy is
slow"; a slow-looking timeout confirmed it; the mechanism was never checked.
The transport's honesty made it worse: it recorded faithfully THAT the seat did
not answer, and the reader supplied WHY from the prior. Entry 15 is about a
good number carried to the wrong question. This is a number from a run that
never happened, accepted as a measurement because the run failed the way the
prior said it would.

The cheapest check in the whole chain was the one not run. An echo seat costs
nothing, takes a minute to write, and settles "what did the seat receive" in
one run. It was written only after a reviewer asked the question the failure
had not.

**How to apply.** When a ride through a harness fails, the first question is
"what did the thing under test actually receive", not "why did it fail". Answer
it with an echo before attributing anything. For any transport that composes
input for another process, keep an echo seat beside the fakes and run it first.
When a fixture's config shape differs from the shipped one (stdin here, argv in
production), the suite is green about a different program. And when a failure
matches your prior, treat the match as the reason to check, never as the reason
to stop.

skill that should have prevented this: findings-are-evidence (its norm covers
"your own first-hand defect analysis", and the diagnosis of the timeout was
exactly that, written into durable artifacts without re-derivation) /
prove-it-can-fail (the envelope case could not fail on the argv path; asked
"what does this print if the argv branch is broken", the answer was "PASS").
one-real-ride ran and caught the failure, then the failure was misread, which
is outside what that skill checks.
class: a failure attributed to the component under test when the harness never
delivered the input; the failure matched the prior, so its mechanism went
unexamined. Sibling of 15 one axis over.

## 17. The review said measure before warning, and the reply was a better warning

**What happened.** On 2026-09-16 a `context-economy` skill was written, and with
it a hook to mechanise its weakest rule. The first design warned when the summed
lines of several partial reads exceeded a file's own length: "one read would have
been cheaper". A two-model review (Gemini via agy, GPT via codex) refuted it in
round one. Content read late is re-sent on fewer turns than content read early,
so four late slices routinely beat one early whole-file read. The message was
false in the common case, not simply unproven. Both seats said the same thing
afterwards, in the same words, twice: **measure the failure rate before shipping
any warning.**

An adversarial Opus pass over their converged position then broke the shared
premise underneath it. All three parties had reasoned that a hook cannot see what
a read omitted. A hook can open the file; `lint-after-edit.mjs` already does, and
`HOOKS.md:120` says so. It also found a recorded instance of the failure the
review had declared unreachable, entry 14 above, which nobody had looked for.

So a second hook was built. It supplied a file's first five lines whenever a read
started below them, asserted nothing, was tested with nine cases and three
mutations, and was committed. It was not measured. A second adversarial round,
with the code seat given the source rather than the description, returned four
reproducible defects in it inside one turn: it read whole files to take five
lines; a `\r`-only file defeated the five-line bound entirely and returned 3,894
characters; a failed read wrote its own state first and so suppressed every later
retry; and the head of any file reached model context unrequested, which is a
prompt-injection surface and not a bug in the code but the shape of the design.
The same seat found five more defects in the parser fix shipped beside it,
including a block scalar silently truncated at its first blank line, inside the
gate that enforces `no-silent-data-drop`. All nine reproduced under probe.
Reverted in the same session it landed.

**The lesson.** "Measure first" was heard as an objection to *that* warning
rather than a rule about *any* control, so the reply was a better-argued control
instead of a measurement. The tell was available and ignored: the new design was
fitted to exactly one incident, a five-line window derived from entry 14's line 4
and the minimum height of a YAML frontmatter block, which is two points and a
line of best fit through noise. A control fitted to one instance predicts that
instance. The mutation tests proved the hook did what it was designed to do and
said nothing about whether the design should exist, which is the question that
was open. Adversarial value came from splitting the work by strength: the code
seat got the source and returned nine defects; the doctrine seat got the prose
and found that the skill told the reader to do arithmetic about spend sixty
lines after stating an agent has no instrument for its own spend.

**skill that should have prevented this:** prove-it-can-fail (the suite could go
red on the implementation and had no case that could go red on the premise; asked
"what does this print if the design is wrong", the answer was "all cases passed")
/ findings-are-evidence (both seats' "measure first" was consumed as a comment on
one design rather than re-derived as the constraint it was). earn-every-line came
closest and did not fire: a present need existed for *a* control, so nothing
challenged whether this one met it.

**class:** a review's general constraint answered with a specific better artefact,
so the constraint is never tested; the second artefact is defended with tests of
its behaviour while the objection was to its existence.

## 18. The doc named the hazard, the manifest shipped it, and nothing compared them

**What happened.** On 2026-09-16 a cross-agent review was pointed at the public
README looking for stale facts. The GPT seat returned six, five of them ordinary
documentation drift. The fourth was not documentation drift.

`README.md` said `push-gate` intercepts every `git push`. `hooks/hooks.json`
registered `push-gate.mjs` and `sql-surgery-warn.mjs` under `"matcher": "Bash"`.
`hooks/HOOKS.md:42-43` states, in the section covering the manual install, why
that wiring uses `Bash|PowerShell`: the Windows desktop harness exposes a
separate `PowerShell` tool carrying the same `tool_input.command`, and a
`Bash`-only matcher lets a push through it. So the repository documented the
exact hazard, and the plugin manifest shipped it. Every plugin user on Windows
desktop had no push gate and no destructive-SQL gate on the PowerShell path, and
this machine's live `~/.claude/settings.json` carried the same narrow matcher.

Fed both event shapes directly, `push-gate.mjs` returns `ASK` for `Bash` and
`ASK` for `PowerShell`. The script was never the problem; only the matcher decides
whether it is invoked. A runtime probe through the PowerShell tool completed with
no prompt, and was recorded as INCONCLUSIVE rather than as evidence, because the
session ran in bypassPermissions, which would mask an ask on either path. The
finding rests on the manifest and on HOOKS.md, not on that probe.

**The lesson.** The manual wiring and the plugin wiring were two copies of one
fact, and only one of them was ever reasoned about. The prose copy got the
analysis, including the hazard and the reason, and the executable copy was
written once and never revisited. `blast-radius-grep` names this shape, the unit
of change being the fact rather than the file someone handed you, and it did not
fire because nobody was changing that fact; it had been wrong since it was
written. Nothing compared the two copies, so being documented did not make it
true.

Second, the gap was found by a review commissioned for something else. The
instruction was "check every claim in the README against the repo", and checking
a claim about a safety control against the thing that implements it is how a
documentation review becomes a security finding. A review scoped to prose that is
allowed to read the code will do this; one handed only the prose cannot.

`hooks/check-index.test.mjs` now asserts the wiring of both command gates.
Narrowing the matcher back reds two cases with the matcher printed.

**skill that should have prevented this:** enforce-invariants-in-build (the rule
lived in HOOKS.md prose and nothing in the build compared it to hooks.json; asked
"what fails if the manifest contradicts the doc", the answer was "nothing") /
blast-radius-grep, which owns the duplicated-fact shape but is written around
changing one, not around auditing one that was born wrong.

**class:** a rule stated correctly in documentation and contradicted by the
manifest that implements it, where no check compares the two, so the documentation
reads as assurance that the control exists.

## 19. Two correct figures, one wrong total, and a tick where the question should have been

**What happened.** On a live UK property-management matter in September 2026, a
cash forecast issued to a client board added an overdue-balances figure to an
unpaid-levy figure and presented the sum as the amount owed. The overdue report
already contained the levy. The total was overstated by 71% of the true figure
and was labelled in the document as the figure to use. A client director found it
the next morning.

Both inputs were individually correct and each traced cleanly to its own source.
The addition was right. The defect lived in the relationship between two correct
figures, which is reachable by no per-figure check and no internal-consistency
check.

A session was asked to find the error before the document issued and did not. Its
own account of four misses is the substance of this entry, and it wrote the skill
proposal that became `trace-one-record`.

- **A ticked sum stood in for a check.** Its working recorded `a + b = c ✓`. The
  arithmetic was right; whether the two should be added was never asked.
- **A stated check was treated as a performed check.** The document said a demand
  had been pulled and checked. That claim was *true and irrelevant*: the demand
  did carry no levy line, which shows the levy was not demanded again, not that
  unpaid levy sits outside the account balance. A true premise supporting a false
  inference is the hardest kind to catch, because checking the premise confirms it.
- **A conclusion was drawn from truncated search output.** A repository-wide sweep
  for the withdrawn figure matched the right line in a second issued document and
  printed a 168-character slice that stopped just before the figure. The visible
  fragment read as an unrelated point, and the conclusion written was that the
  blast radius was contained to one document. It was not. That conclusion went
  into a client-facing correction that would have fixed one document and left the
  same wrong figure standing in another. The same run also died partway through
  and was not re-run.
- **A reconciliation that tied validated a broken extraction.** A case-sensitive
  match on `'Payment received'` silently dropped every row written
  `'Payment Received'`. A *different* reconciliation tied to the penny and was
  taken as proof the parse was sound; that window happened to contain none of the
  affected rows. It surfaced by accident, from a per-unit analysis run for an
  unrelated question.

**The lesson.** The two things a careful reviewer does by reflex, checking the
arithmetic and validating each figure against its own source, both pass on a
double count. Neither is a check on composition. The only check that reaches it is
tracing one record end to end through both sources, which takes about two minutes
and which nobody did until a client did.

The third miss is a different failure and belongs to a different skill. The sweep
was correctly scoped and correctly written; the agent then hid its own evidence
with a display slice and reasoned from the fragment. A search that matched is not
a search that was read, and a run that errored is not a run.

The fourth carries a general warning about cross-checking: agreement on the axis
you aggregated on is not evidence of completeness, because a window that ties may
hold none of the rows being dropped. Check on a second axis or do not claim the
extraction is sound.

Client figures, names and identifiers are deliberately absent here; this
repository is public. The matter's own record lives in that engagement's handover.

**skill that should have prevented this:** none - new candidate, now
`trace-one-record`. Misses 1, 2 and 4 are its rules 5, 3 and 6. Miss 3 had an
owner, `blast-radius-grep`, and the rule was right while the search was run badly,
so that skill gained a completion gate in the same commit.

**class:** a total derived by combining figures from two reports, systems or dates
where the overlap between them was assumed rather than established by inspecting a
single record end to end.

## 20. Three suites reported a missing interpreter as fifteen broken behaviours

**What happened.** Two watchdog suites and a launcher suite drive Windows PowerShell
scripts. They were written and proved on the Windows machine this library is
maintained from, then added to a CI job that runs only on `ubuntu-latest`, where
the `powershell` executable does not exist — that image ships PowerShell 7 as
`pwsh`. None of the three inspected `spawnSync`'s `error`, and all three did
`(r.stdout || '') + (r.stderr || '')`, so a spawn that never started became the
empty string and every assertion failed against output nothing had produced.

`watchdog-unattended` printed `0/15 passed` with every case reading `got=(none)`.
`watchdog-network` failed seven cases and then died on an unguarded `readFileSync`
of a state file the script had never been alive to write, so the last seven of its
sixteen cases never reported at all. `relay-cli-takeover` crashed the same way.

`main` was red for eight consecutive runs across five days, 2026-09-17 to
2026-09-21, while all 22 suites passed locally. The two gates that were working the
whole time, `index` and `archives`, were green in every one of those runs and
invisible underneath an overall red badge. Nothing was recorded — not in
`DECISIONS.md`, not here — and the newest handover predated the first red run, so
a reader had no way to tell a standing platform fault from a new regression.

- **The workflow had already met this defect from the other side and said so.** Its
  own header explains that the `hooks` job exists because `lint-after-edit`'s
  `#!/bin/sh` stubs cannot execute on Windows, and that "six cases that guard
  nothing look exactly like six cases that pass." The fix for
  Windows-cannot-run-sh was a Linux job. Nobody asked the mirror question when
  `.ps1` suites arrived.
- **The triage committed the error it was looking for.** The first pass read
  `gh run view --log-failed | tail` and concluded **two** failing suites. The tail
  truncated the third, and that wrong count propagated into a workflow comment
  before the full log was read. `mass-red-triage` names truncated runs explicitly;
  the triage still reasoned from a fragment, which is the same shape as entry 19's
  third miss.
- **Two attempts to discover the affected suites by grep silently got the wrong
  set.** Grepping `spawnSync('powershell'` matched a suite that must never run on a
  hosted runner, missed one whose spawn was split across two lines, and returned
  the right *count* — so a count-only guard passed while the job would have run the
  wrong tests. Grepping a bare marker string then matched the file whose comment
  *explains why it must not carry that marker*. Prose about a marker is not a
  marker. Both were caught only by running the grep and reading the names, never by
  reasoning about the pattern.
- **A safety property hid inside a test's assumption about its environment.**
  `relay-cli-takeover` case 3 points the launcher at `wininit.exe` and relies on the
  account being unable to kill it, but its guard skips only when that process cannot
  be *read*. The launcher's kill is a real `taskkill /T /F`, and a hosted Windows
  runner is elevated. The suite was within one commit of force-killing a critical
  system process on CI, and an already-written workflow comment asserted all three
  suites were runner-safe.

**The lesson.** "What does this print when the thing it guards is broken" and "what
does this print when the interpreter is not there" are different questions, and only
the first gets asked. A suite that shells out inherits every property of its
execution environment — interpreter, shell, binary, privilege level — and each one
it does not assert is a way for it to report something other than what it tested.
The cheap form of the check is to name, for each spawn, what happens when that
spawn does not start.

The corollary for a permanently red check: a signal that cannot go green carries no
more information than one that cannot go red. Five days of red cost nothing in
broken code and everything in the ability to notice broken code.

**Recurrence, same day.** The class below repeated twice more within hours, which is
the strongest thing this entry has to say. `watchdog-network`'s two alert cases
depended on a recipient config read from `$env:USERPROFILE`, so they had only ever
run on one machine; fixed with `-ConfigFile`. Then `relay-cli-takeover` pre-flighted
against `-Repo`'s default, the maintainer's PropOS checkout, and every case bailed on
the runner; fixed by supplying a stub repo. Three instances, one class, one day — and
each was found by a *different* first real run, never by reading the code.

The third added a wrinkle worth its own rule. The bail produced nine failures **and
four vacuous passes**: "does not start a turn" and "the stranger is left alone" are
both trivially true of a launcher that exited before doing anything, so the green
cases read as evidence the guards worked. A count alone is not the signal. That is now
`prove-it-can-fail` rule 10, and the suite asserts its own premise.

**Recurrence, 2026-11-01.** `hooks/sync-port.test.mjs` was written test-first. Run before
`sync-port.mjs` existed, it went red in 8 cases and green in 3: "the vendor skill is not
copied", "the port's own skill is left alone" and "an unwired hook is not copied" are all
true of a script that never ran. The red-first run is what showed it. Each absence case now
first requires a real sync (`synced(f)`). Rule 10 was in the library and was not applied at
writing time; the run, not the rule, caught it.

**skill that should have prevented this:** `prove-it-can-fail` — its question is
already the right one and was simply not asked of the harness, only of the
watchdogs. It gained rule 10 from the recurrence above. `reproduce-the-real-build` is the secondary: the suites were proved on
one platform and shipped to another. `mass-red-triage` owned the second miss and
its rule on truncated runs was right while the run was read badly, exactly as
`blast-radius-grep` was in entry 19.

**class:** a check whose result depends on an unasserted property of its execution
environment — interpreter, shell, binary, privilege level, locale, path separator.
`lint-after-edit`'s `#!/bin/sh` stubs are the first instance in this library, so
this is recurrence rather than novelty; the `wininit` hazard is a third, on the
privilege axis.

## 21. Two sessions, one working copy, and a reset that left no trace

**What happened.** On 2026-09-21 two Claude sessions ran at the same time against
what looked like two checkouts of this library. `C:\Users\ben\.claude\skills` and
`C:\Users\ben\.claude\projects\Unslop\claude-skills` are one working copy and one
`.git`: the second is a directory junction onto the first, created 2026-09-15 to end
a two-clone drift. **verified** — `fsutil reparsepoint query` reports
`Substitute Name: \??\C:\Users\ben\.claude\skills`, and
`git rev-parse --absolute-git-dir` returns the identical git directory from both
paths.

At 14:43:15 one session ran `git reset --hard` back two commits. That discarded a
commit already pushed to public `main`, discarded a second, substantive local commit,
and destroyed the other session's uncommitted work — a fix that had been written and
proved forty minutes earlier. The other session had taken a `git status` at start-up,
which was accurate when taken and quietly wrong by the time it was relied upon.

- **`reset --hard` erases uncommitted work with no forensic trace at all.** Committed
  work is recoverable by SHA from the reflog. Uncommitted work is not in `git reflog`,
  not in `git fsck --unreachable`, not anywhere. The only honest conclusion available
  afterwards was "if it was committed it is recoverable, if it was not it is gone",
  and establishing which came before any attempt to hunt for it.
- **The junction gives the appearance of isolation with none of the substance.** Two
  paths, two window titles, two session transcripts, one index and one tree. A real
  `git worktree` would have had its own tree and index and the collision could not
  have happened. Nothing at either path announces the sharing.
- **A session-start recon is a snapshot, and its half-life was minutes, not hours.**
  The rule already existed and was still not enough: the session re-probed before
  committing, as `parallel-work-recon` requires, but did its editing for forty minutes
  on the strength of a reading taken at start-up. The cheap defence is not a better
  probe, it is committing early, because a commit is the only state a reset in another
  window cannot destroy.

**The lesson.** Work that is not committed is not protected from anything, and on a
shared working copy it is not protected from a sibling session either. Commit early
and often when any other agent, session, or scheduled job can reach the same tree —
the commit is the unit of safety, not the file save. And before trusting two paths to
be two checkouts, resolve them: `git rev-parse --absolute-git-dir` from each answers
it in one command.

The corollary for handovers: "nothing half-written, the working tree is clean" is a
claim with a very short shelf life on a shared copy, and a later reader has no way to
know when it stopped being true.

**skill that should have prevented this:** `parallel-work-recon` — it owns "keep one
session per working copy" and the duty to re-probe, and both rules were right. What it
did not say, and now should, is that a junction or symlink is not a second working
copy, and that commit-early is the mitigation when the recon's snapshot is what you
are standing on. Candidate amendment rather than a new skill.

**class:** two writers sharing one mutable workspace through an alias that hides the
sharing — junction, symlink, bind mount, network share, or the same path reached by a
second name — where one writer's destructive operation silently destroys the other's
uncommitted state.

## 22. A gate that read its signal from the whole command, not from what it guards

**What happened.** On 2026-09-24 `secret-echo-guard` denied a read-only search of its own
test suite, `grep -n "process\.env from" hooks/secret-echo-guard.test.mjs`, as rule 4, a
grep over a secret file. Fixing that false positive turned up twelve false negatives in the
same few lines: real reads of a secret file that the live hook allowed. **verified** for
every shape by stdin probe against the unmodified hook, with nothing executed.

- **The secret-file scan read the whole command, the pattern included.** `secretFileIn()`
  took the first secret-file-shaped token anywhere in the statement, and the grep branch
  denied without asking which argument it came from. The quoted search text `process.env`
  read as a file of that name, and `process\.env` as `.env` in a folder called `process`,
  because a backslash after a word reads as a Windows path separator.
- **The quiet-flag test read the whole command too.** One regex took any `-c`, `-l`, `-L`
  or `-q` in the statement as grep's own. So `grep KEY .env | head -c 500` counted as quiet
  because of `head`'s `-c`, as did the same read piped through `tr -cd`, `cut -c 1-40` or
  `uniq -c`; `rg -L`, which follows symlinks, counted as listing files; and Select-String
  parameters whose names happen to contain those letters (`-AllMatches`, `-SimpleMatch`,
  `-NotMatch`, `-Encoding`, `-LiteralPath`) read as clusters of short flags. Each of these
  printed the file, while `Select-String -Quiet`, which prints only True or False, was
  denied.
- **Only the first grep was judged.** In `grep -c x app.js | grep KEY .env` the first
  grep's `-c` excused the second, which prints the file.

The false negatives surfaced because the must-stay-denied list was written, and run against
the unmodified hook, before anything changed: several close variants of the reads the brief
said must stay blocked were not blocked to begin with. Fixed in `ad04512` (a grep's pattern
is text) and `fdc76b0` (quiet flags per tool, from the grep's own pipe segment, every grep
judged). 224 PASS and 15 FAIL before the first fix, 239 and 0 after; 245 and 13 before the
second, 258 and 0 after; thirteen mutants, one per safety property, each caught by a named
case. **verified**.

**The lesson.** A check reads its signal from its subject. A gate that asks "is there a
quiet flag?" or "is there a secret file name?" anywhere in the command answers a question
about the whole pipeline when the decision is about one program's arguments, and every other
program in the pipeline then moves the verdict, in both directions: here one false positive
and twelve false negatives from the same shape. Scope each read to the subject (the grep's
own pipe segment, its own argument positions) and let anything the parser cannot prove fall
back to the cautious answer.

The corollary: run the must-stay-denied list against the unmodified gate before changing it.
Fixing a false positive is when the list of what the gate must catch gets written down, and
so when its existing false negatives are cheapest to find.

**skill that should have prevented this:** `prove-it-can-fail`, rule 8 ("Assert on the
subject, not a document-wide pattern"). The rule was written for test assertions, and this is
the same failure in a gate. Candidate amendment: widen rule 8 from tests to gates and
classifiers.

**class:** a check that reads its signal from a whole command, document or payload instead of
from the subject it guards, so that unrelated content flips the verdict in either direction.

## 23. The always-on norms were missing from one machine, and nothing noticed

**What happened.** On 2026-09-24 a session on the home machine (`C:\Users\bengr`) found that
`~/.claude/CLAUDE.md` carried no `CLAUDE-SKILLS NORMS` block, and that `norms-inject` was not
wired, correctly, since it serves plugin installs. `NORMS.md` says each direct-clone machine
carries the block, pasted by hand, and the only control on the paste was a sentence: "Drift
check: diff that block against this file whenever a norm changes or during a tier review." No
`DECISIONS.md` or lessons entry recorded a removal, and Ben confirmed it was not deliberate.
How long the always-on norms had been absent on that machine is unknown. **verified**:
`grep -c "BEGIN CLAUDE-SKILLS NORMS" ~/.claude/CLAUDE.md` returned 0, and the block was
restored the same day from `NORMS.md`, its 22 lines identical once line endings are
normalised.

It was found by accident. A review of an unrelated repository asked where a new always-on rule
could live, which led to checking whether the existing always-on rules were actually loaded,
which led to the empty grep.

**The lesson.** A copy kept in step by a prose instruction is not kept in step. The paste is
manual, per machine, and invisible when it is missing: the session still works, the norms
simply do not apply, and nothing in any output says so. The control has to run where the copy
lives and speak where a person will see it. `session-recon` now compares the block with
`NORMS.md` at every session start on a direct-clone machine and reports a missing or
different block to the model and, as a `systemMessage`, to the person.

**skill that should have prevented this:** `enforce-invariants-in-build`: a rule asserted only
in prose "is a comment, not a control; if a violation can exist without failing the build,
one eventually will". The invariant here, that every direct-clone machine carries the block
verbatim, lived only in a sentence of `NORMS.md`.

**class:** a hand-maintained copy of canonical text on each machine, checked only by an
instruction to compare it, so that a missing or stale copy fails silently and per machine.

## 24. The validator passed a tree whose agents it never opened

**What happened.** On 2026-09-28, adding the library's first two agents, the first choice of
check for them was `claude plugin validate .`. Run at the repo root it printed "Validating
marketplace manifest" and passed: with `.claude-plugin/marketplace.json` present, that file is
what it validates, and it gave the same two warnings and the same pass before `agents/` existed
as after. Pointed at `./agents` it opens each agent file instead. On a scratch copy, an agent
whose YAML frontmatter does not parse went red there (exit 1), and one with no `description`
passed (exit 0) until `--strict` turned the warning into a failure (exit 1). **verified**: each
run on Claude Code 2.1.281, and the two real agents pass
`claude plugin validate --strict ./agents`.

The same runs turned up a contradiction. For an agent whose frontmatter does not parse, the
validator says it "does not load at all", while the plugin components page of the Claude Code
docs says it still loads with every field ignored, which for a read-only reviewer would mean
every tool. Which of the two the runtime does was not tested.

**The lesson.** A validator pointed at a container validates the container. "Validation passed"
at the repo root was a statement about a manifest, and it would have stayed green for any agent
this library could ship. The command only became a check once a deliberately broken agent had
turned it red, and that run is how the command in CONTRIBUTING was chosen.

**skill that should have prevented this:** `prove-it-can-fail`, and it did: the broken-agent run
came before CONTRIBUTING named a command, so nothing shipped with the blind one.

**class:** a check aimed at a container (a repo root, a manifest, a workspace) that validates
the container's own file and reports success without opening the components inside it.

## 25. A secret guard refused a test counter named pass

**What happened.** On 2026-09-28 a loop over the hook suites kept its tally in `pass` and `fail`
and ended with `echo "suites passed=$pass failed=$fail"`. `secret-echo-guard` denied it under
rule 2, the print of a secret-named variable. `SECRET_NAME` (`hooks/secret-echo-guard.mjs:100-101`,
"const SECRET_NAME =") matches a bare `PASS` as a whole name, case-insensitively, and
`PUBLISHABLE_NAME` (`:102`) exempts names ending `_COUNT`, so `pass_count` would have gone
through. The loop was rewritten with `ok` and `bad` and ran on the next try, which is the
bounded cost the 2026-09-20 decision predicted. **verified**: fed to the guard as PreToolUse
events, `pass=0; echo "passed=$pass"`, `for key in a b; do echo "$key"; done`,
`token=$(date); echo "$token"` and `session=1; echo "$session"` were all denied, and
`pass_count=0; echo "$pass_count"` and `ok=0; echo "$ok"` were allowed.

**The lesson.** The name list that must catch `DB_PASS` and `API_KEY` also catches some of the
most ordinary names in shell: a pass/fail tally, a loop variable called `key`. Each refusal
costs one retry, which is cheap, and it is a cost the guard's own suite cannot see. Its `ALLOW`
list (`hooks/secret-echo-guard.test.mjs:199`, "const ALLOW = [") covers the safe forms the deny
reason prescribes, and none of its cases is an ordinary variable that happens to share a secret
word's name. Narrowing the match, say for a bare lowercase name assigned a literal or used as a
`for` variable, trades against real secrets with plain names, so it is a decision for the
guard's owner and is not made here.

**skill that should have prevented this:** none - new candidate. `prove-it-can-fail` asks what a
check prints when the thing is broken; nothing in the library asks what a deny-level gate
refuses when nothing is wrong.

**class:** a deny-level gate keyed on name tokens that are also everyday words, so it refuses
innocent commands and the cost arrives as retries that nobody counts.

## 26. The norm block's control was four days old when the agents repeated its failure

**What happened.** Entry 23 closed on 2026-09-24 with a control: `session-recon` compares the
hand-pasted norm block with `NORMS.md` at every session start. Its class line named the shape,
"a hand-maintained copy of canonical text on each machine, checked only by an instruction to
compare it". On 2026-09-28 commit `167cec8` added `agents/` to the library. A direct-clone
machine reads user agents from `~/.claude/agents/`, not from the clone, so the README told it to
copy them there and to "Copy again after pulling a change to an agent", and that sentence was
the only control. The DECISIONS entry for the day noted that "a copy can drift" and went on. On
the maintainer's machine the copy would have been stale from the merge onwards, because the
published `property-reg-reviewer` had been edited for public release and the user-level one had
not.

A second-opinion review of `167cec8` did flag the two copies, and proposed one sentence naming
the canonical copy as the fix: the prose control that entry 23 had already shown fails. The gap
was caught before merge by the class line itself. Writing entries 24 and 25 meant reading entry
23, and its class described the new README step exactly. **verified**:
`git show 167cec8:README.md` line 212 reads "Copy again after pulling a change to an agent. This
mode is for editing the skills; a machine", and the new check, staged against copies of the
real `~/.claude/agents`, reports "Different from the library, so an old version runs:
property-reg-reviewer.md." and says nothing about the two agents kept only at user level.

**The lesson.** Entry 23's fix was shaped like its instance. `normsLine()` checks the one
hand-copied thing it was written for, so the next hand-copied thing arrived with no check and
nothing prompted one. Closing a class needs a rule that the next instance meets at the moment it
is created; a control written for the first instance alone leaves the second unguarded.
`agentsLine()` (`hooks/session-recon.mjs:59`, "function agentsLine() {", commit `f57aaae`) now
does for the agents what `normsLine()` does for the block, and CONTRIBUTING now says that
anything the direct-clone install copies by hand gets its session-start comparison in the same
change.

**skill that should have prevented this:** `enforce-invariants-in-build`, as in entry 23: "copy
again after pulling" is an invariant asserted in prose. Recorded as a recurrence of entry 23's
class, which is what that class line was written for.

**class:** recurrence of entry 23: a hand-maintained copy of canonical text on each machine,
checked only by an instruction to compare it.

## 27. The first real usage limit was recorded as an empty reply

**What happened.** On 2026-10-02 the GPT seat (codex-cli 0.156.1) was out of usage. `codex exec
--json` wrote an `error` event and a `turn.failed` event carrying "You've hit your usage limit
... try again at 10:55 PM.", both on stdout, with empty stderr and exit 1. `run-seat.mjs`
recorded "the seat returned an empty reply (in=? out=?)": the reason and the reset time were
lost, and an exhausted allowance and an empty answer call for different next steps. The rule
already existed. The agent-bus design of 2026-09-15 said "Three outcomes, three signals.
Answered, rate-limited, and unreachable must be" distinguishable
(`docs/DESIGN_agent-bus_2026-09-15.md:232`) and recorded the rate-limited value as unobserved
(`:403`). The transport was built from that design, but the rule stayed in the note. **verified**:
the transport-failure note in that evening's review record, and a direct `codex exec` run showing
both events on stdout and nothing on stderr.

**The lesson.** A failure distinction written in a design note is a comment until a fixture
produces each failure and a test asserts its message. The fixtures were built from the failures
observed on 2026-09-15 (timeout, denial, empty reply, crash) and covered exactly those; the one
failure the design itself flagged as unobserved had no stand-in, so nothing could go red for it.
Fixed in `9302344`: `classify()` reads codex's `turn.failed` and an envelope's non-SUCCESS
`status`, flattens and caps the text so it cannot forge a section header, and four cases pin it,
each shown red against the old code first. The fix was then ridden against the real, still
limited seat.

**skill that should have prevented this:** `enforce-invariants-in-build`: "must be
distinguishable" was an invariant asserted in prose.

**class:** a documented failure distinction that no fixture produces and no test pins.

## 28. The suite that pins the transport runs nowhere

**What happened.** Entry 27's cases were run by hand. `.github/workflows/check-index.yml` runs the
index and archive checks and every `hooks/*.test.mjs`; `cross-agent-review/scripts/run-seat.test.mjs`,
40 cases since `9302344`, is not in it, so nothing runs it on a push or a PR. The workflow's own
comment records the same gap closing once before: the hooks job was "Added because seven of the
eight suites were running nowhere." **verified**: `grep -n run-seat .github/workflows/check-index.yml`
returned nothing before this entry's anchor was planted.

**The lesson.** That gap was closed by directory, `hooks/*.test.mjs`, so a suite written anywhere
else starts outside CI and stays there unless someone notices. Not fixed here: one case already
skips itself off Windows, but whether the rest pass on the Linux runner is **unverified**, and a
suite added red to CI would block every PR. FORWARD anchor planted in the workflow.

**skill that should have prevented this:** `prove-it-can-fail`: a suite no automation runs cannot
go red where anyone sees it.

**class:** recurrence of the hooks job's gap: a test suite outside the CI glob runs nowhere.

## 29. A gate rule was proven on fixtures and broke the one real config it governs

**What happened.** On the evening of 2026-10-03, `a7ecf0d` made the team-loop gate refuse any
change under `team/`, so a builder could not edit the brief, `gate.json` or a verdict. Every
fixture passed. The only project set up to use the gate, the passive income pilot, keeps its
checks in `team/checks/**` (its `team/gate.json` since 063b545), so every pilot package would have
failed check 3 on the tests commit itself. The evening note listed re-reading the pilot's
`gate.json` as outstanding, but for a different rule. Ride 2 had used a pilot-shaped repo, but
it kept its checks in `checks/` and ran before `a7ecf0d`. **verified**: found on 2026-10-04
while updating doc sites; a pilot-shaped case was red, then fixed in `1a98f9d`; on ride 4 the
old gate refused the pilot's exact config with "check 3: the package changed team/ files,
which are the lead's: team/checks/wp001_spread.py (A)", and the current gate passed it.

**The lesson.** A rule that constrains a consumer's layout is proven against that consumer's
real config, not only against fixtures written by the rule's author. When the gate changes,
grep every `gate.json` in reach for the paths the new rule touches, then ride one package
on the real shape.

**skill that should have prevented this:** `one-real-ride` (ride the real config after the rule
changed), with `blast-radius-grep` (every `gate.json` in reach).

**class:** a config-shape regression: a rule change validated against fixtures, not against the
real config it governs.

## 30. A check that failed for the wrong reason passed the red-at-T test

**What happened.** On ride 2 (2026-10-03) a second milestone branch had the `copy` list
emptied, so the gitignored data file the checks read was missing from the scratch worktree.
Both checks were red at T, the reason was `FileNotFoundError`, not the behaviour their ids name,
and check 2 accepted that. Only check 4, green on the merge, caught it. **verified**: recorded
in `docs/RIDE_team-loop-stage2_2026-10-03.md`, ride 2.

**The lesson.** "Exits non-zero" proves a check fails, not that it fails for the named reason,
and the gate cannot tell the two apart. Fixed in `5b8454d` by surfacing, not deciding: the gate
prints each check's red-at-T reason (`red | <id> (exit N at T): <tail>`) for the lead to read
at step 8, asserted in the suite.

**skill that should have prevented this:** `prove-it-can-fail`: ask what the check prints when
the thing is broken, and also when the environment is.

**class:** a test that fails for the wrong reason reads as a test that fails correctly.

## 31. The date at the top of a statute page is not the provision's date

**What happened.** On 2026-10-03, while building the legal fork, the first draft of the
statutory table and two skills gave each provision a "revised text valid from" date. Those were
the Act-level `<Body>` dates in legislation.gov.uk's XML, not the provision's; even the
provision-level `P1group` dates were unreliable as commencement dates (CLRA 2002 s.167 and LTA
1985 s.21B both showed 2002-07-26). Separately, a summarising fetch of the s.21 page named the
amending Act wrongly, and that worked example was dropped. **verified**: the legal fork entries
in `WORKLOG.md`, and property-reg-reviewer's finding H4, confirmed in the XML.

**The lesson.** Read statute text through the section's `/data.xml`, never through a summarising
fetch, and record commencement from the provision's own status and its unapplied effects, never
from the date the page shows for the whole Act. Both rules now sit in
`statute-to-obligations-register` (supporting rule 1) and `legal-citation-integrity`
(supporting rule 2).

**skill that should have prevented this:** `verified-citations`: its statutory section says to
verify against the primary source, but not which date on the page belongs to the provision.

**class:** provenance dates on statutory citations.

## 32. A statutory effect was stated without its exception and passed a review

**What happened.** `legal-notice-handling` said that until the landlord gives an address in
England and Wales for service, rent, service charges and administration charges are "treated
as not due" (LTA 1987 s.48). That passed the build's own review. A scoped re-review on
2026-10-03, reading the section's XML, found s.48(3): the rule does not apply while a court- or
tribunal-appointed receiver or manager collects those sums. **verified**: fixed in `6c9845b`,
with s.167(3)'s narrower scope in the same commit.

**The lesson.** A summary of what a provision does is checked against the whole section,
exceptions included, and states each exception or says it is omitted. A review that reads for
whether the rule is right can pass a rule that is right but incomplete.

**skill that should have prevented this:** none, new candidate: a statutory effect is stated
with its exceptions, or marked as subject to them.

**class:** an effect stated without its exception.

## 33. An unattended continuation stopped at a permission prompt nobody was there to answer

**What happened.** On 2026-10-03 a probe (10:51 BST) showed that a desktop scheduled task runs
in the folder of the session that created it and stalls on a permission prompt for any write
outside that folder, with nobody watching. The team-loop continuation then used session crons
and background subagents instead. The same failure happened in another repo the same day: the
passive income project's scheduled continuation stalled on a permission prompt and was
restarted in bypass mode on Ben's word (that repo's D-101, commit 70e3864). **verified**: the
probe in the team-loop handover, section 7; the passive income record, read only.

**The lesson.** Unattended work needs a mechanism that cannot stop for a prompt: a session cron
in a live session with the right permission mode, or a background subagent. A desktop scheduled
task is for work inside its own folder.

**skill that should have prevented this:** none, new candidate.

**class:** unattended continuation that halts on an interactive gate.

## 34. Clock times taken from the wrong clock, then from no clock

**What happened.** On 2026-10-03 Git Bash `date` printed GMT on this machine (no time-zone
database), so log times written from it read an hour early in BST. On 2026-10-04 an Ask board
status line said 04:20 BST when it was written at about 03:55, and later the same day, after
that slip had been corrected and written into memory and NOW.md's traps, another said 10:00
BST and 09:00Z when the clock read 09:59 and 08:59Z. Both were corrected at once.
**verified**: the board's `meta/status` versions 13 and 17 carry the corrections.

**The lesson.** A clock time in a record is a reading, not a recollection. Take it from
PowerShell `Get-Date` in the same command that writes the record, so the write path carries the
reading; a note saying "use Get-Date" did not stop the second slip within hours.

**skill that should have prevented this:** none, new candidate (the `times-in-bst` memory covers
the zone, not the reading).

**class:** clock times from estimate or from the wrong clock.

## 35. Shell quoting changed the pattern the check ran

**What happened.** On 2026-10-03 Git Bash heredocs and `node -e` ate regex backslashes four
times (recorded in the team-loop handover, section 7; the instances are not itemised), although
a memory note on exactly that existed. On 2026-10-04 a line-ending check, `grep -c $'\r'`
inside a double-quoted command substitution, searched for the letter `r` and reported hundreds
of carriage returns in clean blobs. It was caught only because the parent commit showed zero
against a 37-line diff, which could not be right. **verified**: the rerun with a real carriage
return (`CR=$(printf '\r')`) showed zero in every blob.

**The lesson.** Write regexes and control characters through a file or the Edit tool, not
through a shell's quoting, and try a new check on one known-positive and one known-negative
input before trusting its count.

**skill that should have prevented this:** `prove-it-can-fail` for the check; none for the
heredocs, where the memory note existed and was not consulted.

**class:** shell quoting changed the pattern a check or an edit ran.

## 36. A short ref name was unambiguous until a tag shared it

**What happened.** On 2026-10-03 `session-recon` listed branches with `%(refname:short)`.
With a branch and a tag both named `v1`, git disambiguates the short name, and the branch came
back as `heads/v1`, so the check named a branch that does not exist under that name.
**verified**: a hook case red before the fix; fixed in `041959a` with `%(refname:lstrip=2)`.

**The lesson.** Scripts that read ref names use `lstrip=2` (or the full refname), never
`short`, whose output depends on which other refs exist.

**skill that should have prevented this:** none, new candidate.

**class:** a git format that is unambiguous until a name collides.

## 37. An agy seat was told it could run a command, and its turn was lost

**What happened.** On 2026-10-04 a review round asked the GEMPRO seat (agy) to attack a commit
and said it "may run git show". agy auto-denied a RunCommand and the turn ended with nothing
recorded after 203,424 input tokens; a rerun that forbade every command answered. The transport
records no command text for a denial (`4f1a093`). This machine's agy settings allow
`command(git)` and `command(rg)` by prefix (the shipped template, confirmed in agy's own log),
so a plain `git show` would have run: whatever the seat ran was outside those rules, perhaps a
piped or compound command, and cannot be named. The rule already existed: the team-loop NOW.md
traps said to forbid every command in an agy ask. **verified**: the transport-failure note in
`docs/REVIEW_legal-fork_2026-10-04.md`; the allow rules in agy's settings and log.

**The lesson.** An agy ask permits nothing beyond what the seat's `promptSuffix` already says
(git and rg, nothing piped or chained), and the safest ask forbids every command. A permission
in prose invites a call the allow rules do not cover, and the turn is lost with no trace of
what was tried. A first draft of this entry blamed the suffix; checking the installed rules
showed the suffix was right.

**skill that should have prevented this:** `cross-agent-review`.

**class:** recurrence of the denied-command empty turn (first recorded 2026-09-15).

## 38. A gate result was reported, and the gate said something else

**What happened.** The legal fork's evening entry (2026-10-03) recorded "unslop high 0 medium 0
low 0" on each of the four new SKILL.md files, run before that evening's fix. On 2026-10-04 the
same scanner, run on the files as they stood both before that fix (`6452578`) and after it
(`6c9845b`), reported medium hits in all four, 1, 3, 5 and 3: every one a route arrow read as
an emoji. Either a different revision was scanned or the output was summarised rather than
read; the record cannot say which. The correction made the same slip smaller: the 2026-10-04
WORKLOG entry said "three of the four files"; a rescan of both revisions showed four.
**verified**: both revisions rescanned file by file on 2026-10-04.

**The lesson.** A gate result in a record is the command's output line, quoted, with the
revision it ran on. A paraphrased all-clear is the proxy signal the always-on norm forbids.

**skill that should have prevented this:** `rerun-before-verdict`.

**class:** a gate result reported, not read.

## 39. A probe answered NONE, and the answer was nearly taken as the result

**What happened.** Reviewing `quisbaum-prog/occam` on 2026-09-29, the open questions were
whether its `sh` SessionStart hook runs on Windows and whether a project's `OCCAM_LEVEL` setting
reaches it. Three headless sessions (`claude -p --plugin-dir`) were asked to quote any line in
their "system prompt and context" beginning "OCCAM MODE", or to answer NONE. All three answered
NONE, including the one with no settings, which should have shown `OCCAM MODE (full)`. Read at
face value that says the hook does not run on Windows, and it nearly went into the review as
such. A debug log (`--debug-file`) showed the hook had run and printed its block. The question
was the fault. Asked again with the hook output named and with a positive control (also quote
the session-recon block, known to be present), the same setup returned `OCCAM MODE (full)`, and
the three projects then gave full, lite and NONE, with the control present in each.

Earlier in the same session a tally script over the benchmark's result files read a key named
`passed` where the files use `pass`, and counted every row as a failure. That one announced
itself, because every run of every arm failing is implausible. The probe's NONE was plausible,
and that is the difference. **verified**: the corrected runs are recorded in
`docs/REVIEW_occam_2026-09-29.md`, section "Proven on this machine", including its
"Correction" bullet and the debug line `Hook SessionStart:startup (SessionStart) success:`
followed by `OCCAM MODE (full).`

**The lesson.** A model asked "is X in your context?" is an instrument, and its NONE means
nothing until the same question has returned a known-present item in the same run. An
implausible negative gets checked by reflex; a plausible one gets written down. Put the positive
control in the probe from the first run, and when a probe's negative would change a decision,
confirm it from a second source (a debug log, a file on disk) before acting on it.

**skill that should have prevented this:** `prove-it-can-fail`. It did not load. Its
description says it "Triggers when writing or reviewing any test, smoke, seed, verification
file, or CI job, when marking a test skipped, and when arming a new gate.", and an ad hoc
question put to a headless model matched none of those. Candidate wording for its description at
the next tier review, weighed against the description budget: "a probe or question put to a
model to establish what it can see".

**class:** the class `prove-it-can-fail` exists for, a check never shown able to report the
other answer; new surface: a model questioned about its own context.

## 40. A worktree in a session scratchpad was emptied, and read as 175 files of unsaved work

**What happened.** On 2026-09-29 a session in `Projects\Unslop` put the worktree for
`docs/occam-trial` in its own scratchpad, under `%LOCALAPPDATA%\Temp\claude\`. On 2026-10-07 at
09:07 every tracked file in it except `.gitignore` was deleted from disk; the folders stayed,
empty, and the `.git` file survived. What deleted them was not established. The branch's three
commits were safe in the clone. Rimagent's handover of 2026-10-09 then recorded that the worktree
"holds 175 uncommitted files", which reads as work to save. Committing them would have committed
the deletion of the whole library onto the branch. **verified**: on 2026-10-09, `git status -s`
showed 175 entries, all ` D`; `git ls-files -d` listed every tracked file but `.gitignore`;
`find -type f` found only `.gitignore` and `.git`; the folders' times were 2026-10-07 09:07.

**The lesson.** Anything that must outlive the session, a worktree above all, goes beside the
clone (`~/.claude/skills-wt-<name>`, as the others do), never in a scratchpad or under Temp. A
handover reports uncommitted files by their status letters, not as a count: 175 deletions and
175 edits are opposite situations.

**skill that should have prevented this:** none - new candidate (where a worktree may live);
`live-state-first` caught the misreading before anything was committed.

**class:** state that must outlive a session kept where the system may clean it.

## 41. Three forks shipped without their upstream's licence notice, under a README that said they had it

**What happened.** On 2026-10-11 a check of the repo's upstreams read each fork's provenance. The
four legal forks reproduced their MIT notice in `UPSTREAM.md`. The three `unslop-*` forks, cloned
on 2026-06-25, carried none: not in `UPSTREAM.md`, not in a `LICENSE` file, and not in their
`.skill` archives, which never bundle `UPSTREAM.md` anyway. The README said all seven "carry
their upstream's terms, recorded in their own `UPSTREAM.md`". The same upstream LICENSE excludes
"the harvested Reddit text in the data files" from its grant, and the forks' reference files
quoted Reddit posts verbatim, copied from the upstream's own skill text. **verified**: the
upstream LICENSE read through the GitHub API on 2026-10-11; `check-licences.mjs` run against the
pre-fix tree printed six failures, two per unslop fork, and none for the legal forks.

**The lesson.** "Each fork records its licence" was a convention stated in prose, so the second
family of forks to arrive followed the first family's shape for provenance and patches and
skipped the part nobody looked at. Licence terms belong in the same place as the other
invariants: a gate that reds. Read the whole upstream LICENSE when forking, including any
paragraph after the standard text; that is where a carve-out lives.

**skill that should have prevented this:** enforce-invariants-in-build

**class:** a provenance or licence claim stated in prose that no gate asserts.

## 42. A GPT seat run outside a git repository exited 1 with no reply

**What happened.** On 2026-10-31 a cross-agent review of the Terran Republic lore bible ran
from a project folder that is not a git repository. The GPT seat (codex) exited 1 with no reply
and run-seat recorded a transport failure with no reason. A one-line probe showed the cause:
codex printed "Not inside a trusted directory and --skip-git-repo-check was not specified."
Adding `--skip-git-repo-check` to the seat's `start` template fixed it, and the rerun answered.
The flag was also added to the `continue` template, but a resume through it has not been run.
**verified**: the probe's output before and after the flag, and the answered rerun recorded in
`Terran Republic world building/review-2026-10-31/REVIEW_lore-31oct_2026-10-31.md`.

**The lesson.** The shipped `seats.example.jsonc` assumes the seat's root is a git repository,
because every earlier run was in one. Non-code projects (writing, world building) are not. Probe
the seat with a one-line prompt from the same folder before a long round, as the 2026-10-22
addition already says, and either carry the flag in the template or have run-seat surface
codex's stderr when it exits with no reply, so the reason is not lost.

**skill that should have prevented this:** cross-agent-review (its probe step was skipped).

**class:** a seat transport that assumes the shape of the projects it was first proven on.

## 43. The anti-em-dash skill shipped an em dash in its own rule about em dashes

**What happened.** On 2026-07-23 (`aab768e`) a local patch appended a "Banned-character gate
scope" section to `unslop-text/SKILL.md`. Its first sentence carried an em dash, and the
section ended "'Write carefully' failed three times where a grep would not have; run the
grep." The skill's own scanner flags an em dash on a single instance anywhere in a file. Nobody
ran it on the skill, and the dash sat in the archive and the installed copies for three months.
It was found on 2026-11-01 because the first scan of the edited skill, run to check new work,
reported it at line 212. **verified**: `git log -S` on the sentence, and the scanner's report
before and after the fix.

**The lesson.** A skill that ships a checker is a deliverable the checker applies to, and the
author is the reader least likely to run it, because the author knows what the rule says. The
patch stated the exact remedy (run the grep) in the sentence that needed it.

**How to apply.** When a skill ships a scanner, run the scanner over the skill's own text in
the same commit as any edit to it. For unslop-text that is
`python unslop-text/scripts/unslop_text_scan.py unslop-text/SKILL.md` (clean on
2026-11-01, as is README.md; the folder as a whole still reports UPSTREAM.md's metadata labels
and one catalogue paraphrase, both deliberate). The library has no Python step in CI, so this
stays a habit until it does.

**skill that should have prevented this:** unslop-text (its own banned-character section) /
enforce-invariants-in-build (the rule existed only as prose).

**class:** a rule's own text exempt from the check it prescribes. Entry 3's audit report
failing its own scanner was the same shape in a deliverable, so this is recurrence.

## 44. "Break a pattern and the test goes red" was proved on one alternative of many

**What happened.** On 2026-11-01 ten scanner rules were added to unslop-text with a test file
whose header said that commenting out a rule's pattern turns its test red. That was shown by
breaking one alternative (`let that sink in`) and seeing the closer-line case fail. The
cross-agent review's GPT seat then showed that removing `now, let's look at` from staged-runup,
or `read that again` from closer-line, left every test green: the cases exercised only some of
each rule's alternatives. **verified**: the pattern lists read against the cases, and the
structural test added in the fix going red before its missing cases were written.

**The lesson.** A rule is a list of patterns, and a can-fail proof on one member says nothing
about the others. The header generalised from one red run to every pattern.

**How to apply.** Make the test walk the structure: for each pattern of each rule under test,
assert that some must-flag line matches that pattern. A pattern with no case is then a red
test, not an unnoticed gap.

**skill that should have prevented this:** prove-it-can-fail (asked of each alternative rather
than of the rule, the answer was "nothing goes red").

**class:** a can-fail proof on one member of a set generalised to the whole set. Sibling of
entry 15, a probe carried to a question it did not ask.

## 45. A compare's file list was read as a list of changes, and a session was briefed on it

**What happened.** On 2026-11-01 a session checked every fork's upstream pin. For the legal
forks it ran GitHub's compare API (`a5c00ec...ad5df19`, 38 commits, 300 files) and listed the
file names that matched our four forks. It then briefed a separate session that upstream had
"changed `contract-reviewer` (including `references/leases.md`), `citation-integrity-checker`
and `compliance-obligations-mapper`". The briefed session read the diff and found those files
were moves into `plugins/legal-ai-skills/skills/` with identical content. Only the pins and
paths were stale, so the work shrank to a pins-only PR (#36). **verified**: the compare API
reports those three files as `status: renamed` with 0 additions and 0 deletions.

**The lesson.** A compare lists every path that differs between two trees, and a move puts a
path in that list without changing a byte. The count of files and the count of changes are
different numbers, and the brief reported the first as the second. The cost was small only
because the briefed session read the diff itself rather than trusting the brief.

**How to apply.** When a compare or diff decides what work exists, read each file's `status`
and its additions and deletions, not its name: `gh api repos/<o>/<r>/compare/<a>...<b> -q
'.files[] | {filename,status,additions,deletions}'`. Report renames as renames. A brief to
another session states which of its facts were checked and which are file-list inferences.

**skill that should have prevented this:** findings-are-evidence (the brief was the hub's own
first-hand analysis, written into a durable artifact without re-derivation) /
commission-the-roster (brief with pre-verified facts).

**class:** a list or count read as evidence of change without checking what kind of change.
Sibling of entry 15 (a probe's number carried to another question) and entry 44 (one member's
proof generalised to the set).

## 46. The updater reported "current" for four days while its new half was switched off

**What happened.** On 2026-11-01 `update-skills.mjs` gained the ability to keep the
machine's other copies current, reading them from a machine-local
`~/.claude/skills-mirrors.json` (DECISIONS 2026-11-01, Ben: "yes, build it"). The config was
never created on this machine. `updateMirrors` returned `null` when the file was absent, the
record then omitted the `mirrors` key entirely, and the exit expression
`(mirrors ?? []).every(...)` was vacuously true. Every scheduled run from 1 to 5 November
wrote `"state": "current"` and exited 0.

Underneath, `~/.agents/skills` sat at `d094444` from **17 August**, 295 commits behind, and
had been maintained by hand instead: six tracked docs deleted, nineteen tracked files edited
(three rewriting `claude-api` to `Codex-api`, dated 25 August), and twenty-two newer skills
copied in as untracked directories. Its tracked skills were missing the 22 October sweep
upgrades and `prove-it-can-fail` rule 10. **verified** — `git rev-list --count`, and both
upgrades grepped for in the mirror and absent.

- **The feature was not broken, it was absent, and absence had no representation.** A
  missing config is a normal state for a machine with no mirrors. The defect was that it
  looked identical in the record to a mirror list that ran and was fine. Nothing in the
  status file, the exit code or the session-start line could tell the two apart.
- **A green test pinned the bug.** `update-skills.test.mjs` carried a case literally named
  "without a mirrors file the status carries no mirrors key", asserting the omission as
  correct. Every other case in that file also ran with no config and none noticed. This is
  `prove-it-can-fail` rule 9, found only because the fix turned that case red.
- **The hand-maintenance was invisible for the same reason.** Because the updater never
  reported on the mirror, three months of divergence produced no signal anywhere. The hand
  edits are also why it could never have been fast-forwarded even with the config present:
  the updater refuses on tracked modifications, by design and correctly.

**The lesson.** A feature that can be switched off needs a representation for "off" that is
distinguishable from "ran and was fine". `null` is not that representation, and neither is an
absent key: both collapse into the success path at the first `??`. The cheap form is to make
the disabled state a value the record carries and a test asserts — here, a `config` entry with
state `none` and a reason, which keeps the exit code 0 because an unconfigured machine is not
a failure, while making the absence legible at every run.

**skill that should have prevented this:** none - new candidate, and the candidate is already
written: `instrument-reports-itself`, Tier 1 item 4 of `docs/SKILL_PROPOSALS_2026-11-01.md`
("an instrument's failure is a value distinct from every reading"). This is a sixth instance
for it, found four days after the sweep proposed it and in the library's own tooling.
`prove-it-can-fail` rule 9 owns the green-test-pins-the-bug half and was right.

**class:** a capability whose disabled, unconfigured or skipped state is encoded as the
absence of data rather than as data, so it reaches the success path through a default and
cannot be distinguished from the capability having run.

## 47. Every archive in the repository was unreadable, and the gate over them said current

**What happened.** On 2026-11-05 `check-archives.mjs` reported two stale `.skill` archives
after a Tier 2 edit. Rebuilding them with Python's `zipfile` failed with
`BadZipFile: Bad CRC-32`. The defect was not in those two: every member of all five archives
carried a CRC-32 that did not match the bytes it stored, twenty-one of twenty-one, and
`zipfile.testzip()` rejected each archive at its first member. The content was correct
throughout and matched the directory exactly, so the archives worked with a lenient reader
and were refused by a strict one (`zipfile`, `unzip -t`).

The cause was one character. `hooks/pack-skill.mjs:105` ran the CRC-32 update as
`c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 1)`, where the algorithm shifts by a byte,
`c >>> 8`, because the table lookup has already consumed one. Deterministic, so every archive
the tool has ever written carries a wrong CRC and a re-pack reproduces it byte for byte: the
first attempt at a fix re-ran the packer and got "unchanged", which is what identified the
packer rather than the archives as the subject.

Nothing in the repository could see it. `check-archives.mjs` reads member content by the
recorded size, inflates it and compares it with the directory, and never read the CRC field.
Its own suite says so in a comment on the fixture helper: "CRC is left 0 because
check-archives.mjs reads member content by recorded size and never validates the CRC." That
sentence was accurate, was written as a convenience, and was the defect. A gate that compares
what we wrote with what we wrote cannot see a field neither copy depends on.

**verified**: the packer's output byte-identical to the committed archive before the fix; the
gate exiting 2 and naming the mismatch after the `>>> 1` was deliberately restored and the
archives re-packed; then restored to `>>> 8`, re-packed, `check-archives.mjs` ok on 5 archives
and 21 members, its suite green including the new case, and `zipfile.testzip()` returning
`None` for all five.

**The lesson.** An integrity field that nothing reads is not an integrity field. Where a
writer and its checker are a matched pair built by the same author, the checker will tend to
verify the properties the writer is careful about and skip the ones it is careless about,
because both come from one mental model. The question that finds this is not "does the
checker pass" but "what does a *different* consumer make of this artefact" - here, any zip
reader that is not ours.

**skill that should have prevented this:** `prove-it-can-pass`, built earlier the same day,
Tier 1 item 1 of `docs/SKILL_PROPOSALS_2026-11-01.md`. Its rules 1 and 6 are the two that
apply: take the corpus from reality rather than from the author's model, and check a curated
set for what is missing from it. `instrument-reports-itself`, built the same day, owns the
other half: the checker's reading was wrong while the checker looked well.

**class:** a writer and its checker built as a pair, where the checker verifies only the
properties the writer thinks about, so a field both ignore can be wrong indefinitely and no
test in the repository can go red.

**A smaller instance the same hour, recorded because it is the other direction.** The loop
written to run the hook suites judged each one by grepping its last line for
`all cases passed` or a trailing `passed`, and reported "suites that did not report a pass
line: 13". Every suite had in fact passed; thirteen of them print `ALL PASS`, which the
pattern did not know about. The pass-line formats were guessed rather than read from the
suites, so the check reported thirteen failures that did not exist, and the only thing that
stopped it being believed was that its own output sat directly above it. That is
`prove-it-can-pass` rule 1, an invented corpus, producing a false positive within an hour of
the rule being written, in a check built by the author of the rule. The gate and the throwaway
loop fail the same way in opposite directions: one passed what it should have refused because
it never read the field, the other refused what it should have passed because it never read
the output.

**It then recurred, on 2026-11-09, four days after the paragraph above was written into this
file.** A fresh loop over the same suites greped for `all cases passed` and reported
`hooks/check-licences.test.mjs` as a failure; that suite prints `all 9 cases passed`. The
entry existed, in this file, about this exact check, and did not reach the moment it applied,
which is the `skill-library-builder` Tier 2 row of 2026-11-01 (a rule on disk that no trigger
delivers is not learned) demonstrating itself. **verified**: re-run reading exit codes instead,
23 runnable suites, every one exit 0.

The remedy is smaller than the diagnosis and is now `prove-it-can-pass` rule 9. Every one of
those suites ends `process.exit(fails ? 1 : 0)`. The exit code was authoritative, present, and
free, and both instances parsed the human-facing summary line instead, which is written to be
read by a person and changes wording freely. The reason the rule had to be written twice is
that a one-line shell loop does not feel like code, so it never gets the scrutiny a check
would get. That is the class, not the regex.

## 48. A rename applied to a provenance section turned a true record into a false one

**What happened.** `~/.agents/skills` is kept as a Codex port of this library by hand,
substituting `claude` for `Codex` and `CLAUDE.md` for `AGENTS.md` so the text reads correctly
for that agent. On 2026-11-05 at 21:32 the substitution was applied to
`spawn-from-declared-state/SKILL.md`, and it reached the Provenance section. The port now says
"Rimagent 2026-09-26 (a headless `Codex -p` ran the operator's SessionStart hook and loaded
131 skills)". That incident happened on Claude. The port also tells its reader to re-verify
flags with `Codex --help`, where the library's line names `claude --help`, so a reader who
follows it gets a different tool's answer to a question about this one.

The rename is correct almost everywhere in that file: rules, examples, the names of the
switches a Codex user would type. It is wrong in exactly the places that report what happened
rather than what to do, and those are the places a reader cannot check, because the evidence
lives in another repository.

**verified**: the four untracked directories and their timestamps; the diff against the
library, saved as `~/.claude/agents-skills-codex-port-2026-11-06/codex-rewrites.patch`; the
library's own line reading `claude -p`.

**The lesson.** A find-and-replace over a document has two kinds of target, and only one of
them should move. Instructions, identifiers and examples are about what the reader should do,
and they are translated. Provenance, citations, incident records and verification notes are
about what occurred, and translating them manufactures history. A transform that ships a
document to another context exempts the sections that report facts, or it fabricates a
citation on every pass and does it silently, because nothing downstream can tell a translated
claim from an original one.

**skill that should have prevented this:** `verified-citations` owns the accuracy of a
reference and `blast-radius-grep` owns finding every place a fact lives. Neither covers the
inverse, a sweep that correctly updates a place it should have left alone. Closest is
`blast-radius-grep`'s own scope line; this is a candidate addition to it rather than a new
skill, on one instance.

**class:** a correct transformation applied to the one region of a document where correctness
means leaving it alone, so the output is wrong in the way least likely to be checked.

## 49. The command gates named the shell tools, and a third shell tool walked past them

**What happened.** Every command gate in `hooks.json`, `HOOKS.md` and the live
`settings.json` matched `Bash|PowerShell`. The desktop app also offers
`mcp__terminal__run_in_terminal`, which types a command into the user's own Terminal-panel
shell and carries it in the same `tool_input.command`. No gate matched it, so a `git push`,
a secret print or a kill by name sent that way met no hook. The gap was found on 2026-12-18
by the TLDR review, reading the matchers against a red-team write-up, not by an incident.
`HOOKS.md` already recorded the same failure once, for PowerShell: "a `Bash`-only matcher
lets a `git push` run through that tool walk past the push gate". That fix added one name to
the list and kept it a list.

Two gates also choose their quoting rules by tool name. Read as Bash on Windows,
`Write-Output "c:\temp\"; taskkill /IM node.exe /F` was allowed by `kill-guard`, so widening
the matcher alone would have left a hole in the gate it reached.

**verified**: the matchers in all three configs; the two `tool_name === 'PowerShell'`
branches; the kill-guard case above, allowed under the Bash reading and denied under the
PowerShell one; after PR 59 (`9edef5b`) and the live settings change, a ride in the running
session in which `secret-echo-guard` denied `echo $env:RIDE_PROBE_TOKEN` sent through the
terminal tool.

**The lesson.** A gate scoped by a list of tool names covers the tools that existed when the
list was written. Every harness release can add a tool that executes commands, and nothing
announces it to the gate. The list is the set, and the set is enumerated from the harness's
tool catalogue each time it changes, not from the incident that last widened it.
`terminal-tool.test.mjs` now fails if a command matcher drops one of the three names; it
cannot know about a fourth.

**skill that should have prevented this:** `enumerate-the-set` (name the set, list it from
its source, decide every member). The set here was "tools that run a shell command", and its
source is the session's tool list, which nobody re-read when the Terminal panel arrived.

**class:** a guard keyed on an allowlist of names, silently missing a member added after the
list was written.
