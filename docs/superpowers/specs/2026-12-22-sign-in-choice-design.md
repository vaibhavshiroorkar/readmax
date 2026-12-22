# Signed-out library, and choosing whose library to use at sign-in

Status: approved 2026-12-22, all five points. Page code built the same day.

What differs from the text below:

- Ending the revoke at sign-out, and the `plan.ts` fix under "Not in this
  change", were released in 0.5.3.
- Directions are per device since 0.5.5. They belong to one account and are
  never carried to another. A device the account sets to Get only is offered
  the account's library alone, and a Send only device its own library alone.
- "Use the account's library": plain settings are not kept out. The account's
  value wins at the join, and later changes sync as usual.
- Android's background upload job is stopped before the picker opens and
  before a sign-out, and is set again only by the first sync after the join.
- Known limit: the page's storage reaches the disk about a second late, so a
  kill or power cut right after a join can lose it (`docs/PENDING.md`).

## What the user asked

"Also ensure this app has offline/local mode so even if we logout, whatever
was saved remains, so we can log in with new acc and it saves to that with an
opening screen to use local, or that account's sync (if it has)" and
"transfer sync to another acc option as well add".

## What happens today

- **Signing out deletes nothing here.** Verified by reading `signOut`,
  `startSignOut` and the Rust `sign_out`: only the token goes, and book sync
  turns off. Books, places in books, settings, groups, tags and sub-libraries
  stay, and no screen needs an account. No test proves it yet.
- **Signing out revokes Google's permission.** Google's OAuth page for native
  apps says revoking removes all scopes and ends "any issued access or refresh
  tokens for all clients registered under that project". So signing out on the
  PC should also sign out the phone. One old Stack Overflow report says
  Readmax's kind of permission (`drive.file`) then no longer sees the files
  made before. Assumed, not tested: it needs a throwaway account.
- **Signing in asks nothing.** Sync starts at once and merges both sides.
- **Old deletes cross into the new account.** Verified with a throwaway test
  of `planBookSync`: a book deleted here under the old account is moved to the
  trash in the new account's Drive, and a book deleted in the new account is
  removed here. Settings and sub-libraries carry delete marks the same way, by
  reading. **Switch account has this flaw too**, since it copies those files.
- **"Already uploaded" notes stay after a sign-out.** Going back to an account
  that holds an older file of this device can then skip an upload. Switch
  account clears them (`forgetAccountCaches`); a plain sign-in does not.

## The design

One rule: **joining an account never deletes anything, on either side.**

### Signing in

1. The chosen account is held apart, not in use, with the code Switch account
   has (`beginSwitch`, `commitSwitch`, `cancelSwitch`). Nothing is written.
   Closing Readmax now leaves it signed out.
2. Readmax reads what the account holds: its devices' files and the books in
   its Readmax folder. If that fails, it says so and stays signed out.
3. Then one of:

| This device | The account                   | What happens                                                                     |
| ----------- | ----------------------------- | -------------------------------------------------------------------------------- |
| has data    | empty                         | Uses this library. "new@gmail.com was empty. Your library is being saved there." |
| empty       | has data                      | Uses the account's library, and says so.                                         |
| any         | the same account as last time | Goes on as after being offline, normal deletes included. No question.            |
| has data    | has data                      | The opening screen.                                                              |

"Has data" means a book, a group or a sub-library. Settings alone do not count
on this device; any device file counts in the account.

### The opening screen

It fills the page, at phone and PC width.

```
+------------------------------------------+
|  Which library do you want to use?       |
|  new@gmail.com already has one.          |
|                                          |
|  This device          212 books          |
|  new@gmail.com        140 books,         |
|                       from 2 devices     |
|  On both               35 books          |
|                                          |
|  (o) Combine both          Recommended   |
|      Everything ends up on this device   |
|      and in the account. The 35 books on |
|      both are kept once.                 |
|                                          |
|  ( ) Use this device's library           |
|      Your 212 books are saved to the     |
|      account. Its other 105 books stay   |
|      there and do not come here.         |
|                                          |
|  ( ) Use the account's library           |
|      Its 140 books come here. Your other |
|      177 books stay on this device and   |
|      are not uploaded.                   |
|                                          |
|  Nothing is deleted on either side.      |
|                                          |
|  [ Continue ]              Cancel        |
+------------------------------------------+
```

Cancel leaves this device as it was: signed out, or on the old account.

| Choice        | Books                                       | Groups, tags, sub-libraries   | Settings          |
| ------------- | ------------------------------------------- | ----------------------------- | ----------------- |
| Combine       | both, matched by content                    | both                          | the newest change |
| This device's | all of these; the account's others stay out | the account's others stay out | this device's     |
| The account's | all of its; the others here stay out        | the others here stay out      | the account's     |

For a book on both sides, the most recent reading place wins in every choice.

After the choice, sync runs both ways as usual. What stayed out is not lost or
hidden. The Account page shows a line for it, with a button that joins it
later: "177 books are only on this device. **Add them to the account**", or
"105 books are only in the account. **Bring them here**".

An account whose rule names another main device only sends, so this device can
only receive. The screen then offers the account's library and says why.

### How a join avoids deletes

- Delete marks from before the join, on both sides, do not act on the other
  side. This device's own and the carried ones are not passed on. A book, group
  or sub-library that is here is stamped again, so an old mark cannot win.
- The list of what stays out (`src/sync/keptOut.ts`: book hashes, settings
  keys, sub-library ids) filters what each sync reads and sends.
- Every sign-in clears the account caches, "already uploaded" notes and the
  seen Drive copies included. So an empty listing after a sign-in is never
  read as a delete.
- The choice is saved before the account is put in use. Sync does not run for
  an account this device has not joined.

### Signing out

- Readmax stops revoking. It forgets the account on this device only, as
  Switch account already does, so the other devices stay signed in. The page
  links to myaccount.google.com/permissions for ending access everywhere.
- The page then says: "Signed out. Your 212 books, places and settings are
  still on this device. Sign in to any account to sync them."

### Moving to another account, easy to find

The Account page's first card gets the address and two plain rows, in place of
the small links at the end:

```
Google account
  me@gmail.com
  Move to another account                >
    Take your library and sync with you
  Sign out                               >
    Your books stay on this device
```

Move runs today's Switch account flow. Its "Merge?" question becomes the
opening screen. If the user picks the account's library there, nothing is
copied and the old account gets no "moved" note, since nothing moved.

## Approaches

1. **One join step, then normal sync, with a kept-out list (recommended).**
   Reuses the switch flow. Cost: one small filter in the three syncs.
2. **A separate library per account.** The cleanest split, but it needs a
   database per account, and the user wants the local library to move into the
   new account. Much more work.
3. **One-way sync for "this device's" and "the account's".** Direction exists
   already, but it lasts: reading places would stop flowing one way.

## Goals, non-goals

- Goal: signed out, everything works; signing in never surprises.
- Non-goal: two accounts at once, or clearing an account's old data.
- Anti-goal: any book, group or place removed by a sign-in, sign-out or move.

## Checks

- Tests first: sign-out leaves every store as it was; each table row above;
  each choice with the fake Drive over two syncs, with a second device; old
  deletes on both sides; a sign-in back to the first account; Cancel and a
  failed read write nothing; Switch account with old deletes.
- Browser at phone and PC width with a fake Drive; the emulator without a
  Google account. Never the user's Drive.
- Not checkable here: a real sign-in with two Google accounts.

## Not in this change

`plan.ts` reads an empty listing of the same, known folder as "every book was
deleted in Drive" (verified with the same throwaway test). That is ordinary
sync, next to the 0.5.3 fix, so it is reported to the main chat.
