/** Resolves once `el` stands still: its CSS animations and transitions have
 *  ended. Waits a frame first, so a change made just now has started. */
export async function settled(el: Element): Promise<void> {
  await new Promise((resolve) => requestAnimationFrame(resolve));
  // A cancelled animation rejects; it no longer moves the element either.
  await Promise.allSettled(el.getAnimations().map((a) => a.finished));
}
