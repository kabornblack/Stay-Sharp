// Keeps the reader's place while the list under them changes.

const PARTS = '.card-header, .card-panel :is(p, li)'

/**
 * Call before the change; call the result once the new DOM is in place. It scrolls
 * so that the text being read is where it was.
 */
export function holdPosition(): () => void {
  const visible = [...document.querySelectorAll<HTMLElement>(PARTS)].filter((element) => {
    const box = element.getBoundingClientRect()
    return box.height > 0 && box.bottom > 0 && box.top < innerHeight
  })
  // Readers look around the middle. Holding something higher up, such as the card
  // header, would let a block inserted in between push the sentence away.
  const fromMiddle = (element: Element) => {
    const box = element.getBoundingClientRect()
    return Math.abs((box.top + box.bottom - innerHeight) / 2)
  }
  visible.sort((a, b) => fromMiddle(a) - fromMiddle(b))
  const inOpenCard = visible.filter(
    (element) =>
      element.matches('.card-panel *') &&
      element.closest('.card')?.querySelector('[aria-expanded="true"]'),
  )
  // At the very top with nothing open nobody is mid-read, so new entries may appear there.
  const reading = inOpenCard.length > 0 || scrollY > 0
  const anchors = (reading ? [...inOpenCard, ...visible] : []).map((element) => ({
    cardId: element.closest('.card')!.id,
    text: element.textContent,
    top: element.getBoundingClientRect().top,
  }))

  // Otherwise the browser's own scroll anchoring could correct a second time.
  const root = document.documentElement
  root.style.overflowAnchor = 'none'

  return () => {
    // Matched by text, so a block inserted above in the same card is allowed for.
    for (const { cardId, text, top } of anchors) {
      const parts = document.getElementById(cardId)?.querySelectorAll(PARTS) ?? []
      const same = [...parts].find((element) => element.textContent === text)
      if (!same) continue
      scrollBy({ top: same.getBoundingClientRect().top - top, behavior: 'instant' })
      break
    }
    requestAnimationFrame(() => (root.style.overflowAnchor = ''))
  }
}
