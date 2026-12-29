import type { Block } from '../types'

type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>

function Notes({ text }: BlockOf<'notes'>) {
  return <p className="block notes">{text}</p>
}

function Bullets({ items }: BlockOf<'bullets'>) {
  return (
    <ul className="block">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}

function Numbered({ items }: BlockOf<'numbered'>) {
  return (
    <ol className="block">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ol>
  )
}

function Callout({ tone, text }: BlockOf<'callout'>) {
  return (
    <div className={`block callout callout-${tone}`}>
      <strong className="callout-label">{tone === 'tip' ? 'Tip' : 'Warning'}</strong>
      <p>{text}</p>
    </div>
  )
}

function Quote({ text, source }: BlockOf<'quote'>) {
  return (
    <figure className="block quote">
      <blockquote>
        <p>{text}</p>
      </blockquote>
      {source && (
        <figcaption>
          — <cite>{source}</cite>
        </figcaption>
      )}
    </figure>
  )
}

function renderBlock(block: Block, key: number) {
  switch (block.type) {
    case 'notes':
      return <Notes key={key} {...block} />
    case 'bullets':
      return <Bullets key={key} {...block} />
    case 'numbered':
      return <Numbered key={key} {...block} />
    case 'callout':
      return <Callout key={key} {...block} />
    case 'quote':
      return <Quote key={key} {...block} />
    default: {
      // Compile error here means a Block type is missing a case above.
      const unhandled: never = block
      return unhandled
    }
  }
}

export default function Blocks({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map(renderBlock)}</>
}
