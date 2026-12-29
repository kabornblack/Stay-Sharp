import { useRef, useState } from 'react'
import type { Block } from '../types'
import { emptyBlock } from './draft'

const LABELS: Record<Block['type'], string> = {
  bullets: 'Bullets',
  numbered: 'Numbered list',
  notes: 'Notes',
  callout: 'Callout',
  quote: 'Quote',
}

type Props = { blocks: Block[]; onChange: (blocks: Block[]) => void }

export default function BlockBuilder({ blocks, onChange }: Props) {
  // Stable keys, so focus and inputs follow a block when it moves.
  const nextKey = useRef(blocks.length)
  const [keys, setKeys] = useState(() => blocks.map((_, i) => i))

  function add(type: Block['type']) {
    setKeys([...keys, nextKey.current++])
    onChange([...blocks, emptyBlock(type)])
  }

  function remove(index: number) {
    setKeys(keys.filter((_, i) => i !== index))
    onChange(blocks.filter((_, i) => i !== index))
  }

  function move(from: number, to: number) {
    const swap = <T,>(list: T[]) => list.with(from, list[to]).with(to, list[from])
    setKeys(swap(keys))
    onChange(swap(blocks))
  }

  return (
    <div className="blocks-builder">
      <h3>Blocks</h3>
      {blocks.map((block, i) => (
        <fieldset className="block-editor" key={keys[i]}>
          <legend>
            {i + 1}. {LABELS[block.type] ?? block.type}
          </legend>
          <div className="block-tools">
            <button type="button" disabled={i === 0} onClick={() => move(i, i - 1)}>
              Move up
            </button>
            <button type="button" disabled={i === blocks.length - 1} onClick={() => move(i, i + 1)}>
              Move down
            </button>
            <button type="button" onClick={() => remove(i)}>
              Delete block
            </button>
          </div>
          <BlockFields
            block={block}
            label={`Block ${i + 1}`}
            onChange={(next) => onChange(blocks.with(i, next))}
          />
        </fieldset>
      ))}

      <div className="add-blocks" role="group" aria-label="Add a block">
        {(Object.keys(LABELS) as Block['type'][]).map((type) => (
          <button type="button" key={type} onClick={() => add(type)}>
            + {LABELS[type]}
          </button>
        ))}
      </div>
    </div>
  )
}

type FieldsProps = { block: Block; label: string; onChange: (block: Block) => void }

function BlockFields({ block, label, onChange }: FieldsProps) {
  if (block.type === 'bullets' || block.type === 'numbered') {
    return <Items items={block.items} label={label} onChange={(items) => onChange({ ...block, items })} />
  }

  return (
    <>
      {block.type === 'callout' && (
        <label className="inline">
          Tone
          <select
            value={block.tone}
            onChange={(e) => onChange({ ...block, tone: e.target.value as 'tip' | 'warning' })}
          >
            <option value="tip">Tip</option>
            <option value="warning">Warning</option>
          </select>
        </label>
      )}
      <textarea
        aria-label={`${label} text`}
        rows={4}
        value={block.text}
        onChange={(e) => onChange({ ...block, text: e.target.value })}
      />
      {block.type === 'quote' && (
        <label className="field">
          Source (optional)
          <input value={block.source ?? ''} onChange={(e) => onChange({ ...block, source: e.target.value })} />
        </label>
      )}
    </>
  )
}

type ItemsProps = { items: string[]; label: string; onChange: (items: string[]) => void }

function Items({ items, label, onChange }: ItemsProps) {
  const list = useRef<HTMLDivElement>(null)

  function addAfter(index: number) {
    onChange(items.toSpliced(index + 1, 0, ''))
    // Wait for the new row to exist before focusing it.
    requestAnimationFrame(() => list.current?.querySelectorAll('input')[index + 1]?.focus())
  }

  return (
    <div className="items" ref={list}>
      {items.map((item, i) => (
        <div className="item" key={i}>
          <input
            aria-label={`${label} item ${i + 1}`}
            value={item}
            enterKeyHint="next"
            onChange={(e) => onChange(items.with(i, e.target.value))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              addAfter(i)
            }}
          />
          <button type="button" aria-label={`Remove item ${i + 1}`} onClick={() => onChange(items.toSpliced(i, 1))}>
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => addAfter(items.length - 1)}>
        + Add item
      </button>
    </div>
  )
}
