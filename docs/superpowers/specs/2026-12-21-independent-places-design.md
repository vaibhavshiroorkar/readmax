# Places hold their own groups

Requested 2026-12-21: "Remove inside a sub-library should only remove from
there. Library groups should not affect the sub-library and vice versa."
Status: waiting for approval.

## Today (0.4.43)

- A place stores group paths and book hashes (`places.ts`). Its group tiles
  are the library's own groups, found by path, so they show the library's
  current contents.
- Inside a place, the red **Remove** in the selection bar deletes the book
  from Readmax. Opening a group inside a place shows the library group:
  Ungroup, Rename and Delete there change All books.
- Renaming a library group rewrites the path in every place
  (`renameGroupInPlaces`); deleting one makes its tile vanish from places.

## Data model

A place keeps its own groups:

```ts
interface Place {
  id;
  name;
  createdAt;
  updatedAt;
  deleted; // as now
  books: string[]; // the place's top-level books, by hash
  folders: PlaceGroup[]; // new: the place's own groups
  groups: string[]; // old: library paths; emptied by migration
}
interface PlaceGroup {
  path: string; // "Anime/NHK", unique in this place, any case
  books: string[]; // its own books (not its subgroups')
}
```

Books stay library books (covers, progress, the file). Only membership and
arrangement are the place's. A book that leaves the library drops out of
every place on screen, as now.

## Migration

On each device, once the library has loaded (never against an empty group
list), every place that still has `groups` paths gets them copied:

- Library group `Shows/Anime` with subgroup `Shows/Anime/NHK` becomes place
  groups `Anime` and `Anime/NHK`, each with the books it holds now.
- `groups` is then emptied and the place saved. Same rule for a place that
  arrives from a device still on 0.4.43, so the order of updates does not
  matter. Groups already sync by name, so both devices copy the same thing.

What a place shows right after the update is what it showed before.

## Sync

Same file (`places-<device>.json`, version 1), the newest copy of a place
wins, as now. `folders` is a new field. A device still on 0.4.43 keeps the
field when it edits a place, but shows only the place's loose books until it
updates.

## What each action does

| Where                      | Action                         | Result                                    |
| -------------------------- | ------------------------------ | ----------------------------------------- |
| Place, top level           | Remove (book)                  | Out of the place only                     |
| Place, inside its group    | Remove (book)                  | Out of that place group only              |
| Place, inside its group    | Ungroup                        | Moves to the place's top level            |
| Place                      | Add to / Move to group         | The place's own groups                    |
| Place                      | New group                      | A place group                             |
| Place, group menu          | Rename                         | Renames the place's group only            |
| Place, group menu          | Remove from place              | The group and its books leave the place   |
| All books / library groups | Group, ungroup, rename, delete | Library only; places unchanged            |
| Library group menu         | Add to a place                 | Copies the group, its subgroups and books |
| Anywhere                   | More info, Remove from library | Deletes from Readmax, as now              |

Inside a place, Remove never deletes the book from Readmax. That stays in
More info (asks first).

## Not in this change

- Dragging inside a place (still off, as today).
- The wider library redesign (on hold).
