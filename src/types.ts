export type Block =
  | { type: 'notes';    text: string }
  | { type: 'bullets';  items: string[] }
  | { type: 'numbered'; items: string[] }
  | { type: 'callout';  tone: 'tip' | 'warning'; text: string }
  | { type: 'quote';    text: string; source?: string }

export type Entry = {
  id: string            // kebab-case, used later as a URL hash
  title: string
  summary: string       // one line, shown while the card is collapsed
  tags: string[]
  updated: string       // YYYY-MM-DD
  blocks: Block[]       // any order, any mix, blocks may repeat
}
