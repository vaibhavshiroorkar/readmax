import { describe, expect, it, vi } from "vitest";
import { groupTree } from "./groupTree";
import { fillGroup, type Organizer } from "./organizer";
import { shelf } from "./testing";

function fakeOrg() {
  return {
    changeShelves: vi.fn<Organizer["changeShelves"]>(async () => undefined),
    createShelf: vi.fn<Organizer["createShelf"]>(async (name) =>
      shelf(9, name),
    ),
    renameGroup: vi.fn<Organizer["renameGroup"]>(async () => undefined),
    deleteGroup: vi.fn<Organizer["deleteGroup"]>(async () => undefined),
    orderGroups: vi.fn<Organizer["orderGroups"]>(async () => undefined),
  };
}

// The user (2026-12-22): "Ability to add from library inside groups as
// well".
describe("filling a group from the library", () => {
  const tree = groupTree([shelf(1, "Fiction"), shelf(2, "Shows/Anime")]);

  it("adds the newly ticked and takes out the unticked", async () => {
    const org = fakeOrg();
    const said = await fillGroup(org, tree[0], ["a", "b"], ["b", "c", "d"]);
    expect(org.changeShelves).toHaveBeenCalledWith(["c", "d"], 1, null);
    expect(org.changeShelves).toHaveBeenCalledWith(["a"], null, 1);
    expect(said).toBe("Added 2 books to Fiction. Took 1 book out.");
  });

  it("gives a parent implied by its subgroups a row first", async () => {
    const org = fakeOrg();
    const shows = tree.find((n) => n.name === "Shows")!;
    expect(shows.shelf).toBeNull();
    await fillGroup(org, shows, [], ["x"]);
    expect(org.createShelf).toHaveBeenCalledWith("Shows");
    expect(org.changeShelves).toHaveBeenCalledWith(["x"], 9, null);
  });

  it("changes nothing when the ticks are as they were", async () => {
    const org = fakeOrg();
    expect(await fillGroup(org, tree[0], ["a"], ["a"])).toBe("No change.");
    expect(org.changeShelves).not.toHaveBeenCalled();
  });
});
