import { useState } from 'react'

export default function TagInput({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('')

  function add() {
    const tag = text.trim()
    if (tag && !tags.includes(tag)) onChange([...tags, tag])
    setText('')
  }

  return (
    <div className="field">
      <label htmlFor="tags">Tags</label>
      {tags.length > 0 && (
        <ul className="chips">
          {tags.map((tag) => (
            <li key={tag}>
              <button type="button" onClick={() => onChange(tags.filter((t) => t !== tag))}>
                {tag} <span aria-hidden="true">×</span>
                <span className="visually-hidden">(remove)</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id="tags"
        value={text}
        enterKeyHint="enter"
        placeholder="Type a tag, then press Enter"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          add()
        }}
        onBlur={add}
      />
    </div>
  )
}
